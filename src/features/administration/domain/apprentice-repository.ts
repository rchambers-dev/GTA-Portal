import { clientError } from "@/lib/http/client-error";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/adapters/supabase/client";
import { excludeTestApprentices, isMissingTestColumn } from "./test-apprentice";
import {
  APPRENTICE_COLUMNS,
  apprenticeNamesMatch,
  explainApprenticeWriteError,
  isApprenticeStatus,
  isAssignedGtaId,
  DIFFERENT_PERSON_INSERT,
  isMissingDifferentPersonFunction,
  isUnconfirmedDuplicateNameError,
  mapApprenticeRow,
  toApprenticeInsert,
  type AddApprenticeResult,
  type ApprenticeListItem,
  type ApprenticeNameMatch,
  type ApprenticeInsert,
  type ApprenticeProgrammeOption,
  type ApprenticeRow,
  type ValidatedApprentice,
} from "./apprentice-record";

export type AddApprenticePageData = {
  programmes: ApprenticeProgrammeOption[];
  apprentices: ApprenticeListItem[];
  loadError: string | null;
};

type ProgrammeRow = {
  id: string;
  name: string;
  standard_code: string | null;
  status: string | null;
};

/**
 * Reads programmes and apprentices with the signed-in user's session.
 * RLS decides what comes back. The service role is not used.
 */
async function loadApprenticeRows(supabase: SupabaseClient) {
  const withFlag = await supabase.from("apprentices").select(`${APPRENTICE_COLUMNS}, is_test`).order("created_at", { ascending: false });
  if (withFlag.error && isMissingTestColumn(withFlag.error.message)) {
    return supabase.from("apprentices").select(APPRENTICE_COLUMNS).order("created_at", { ascending: false });
  }
  return withFlag;
}

export async function loadAddApprenticePage(): Promise<AddApprenticePageData> {
  const supabase = await createSupabaseServerClient();
  const [programmesResult, apprenticesResult] = await Promise.all([
    supabase
      .from("programmes")
      .select("id, name, standard_code, status")
      .order("name", { ascending: true }),
    loadApprenticeRows(supabase),
  ]);

  const problems: string[] = [];
  const programmes: ApprenticeProgrammeOption[] = [];
  let apprentices: ApprenticeListItem[] = [];

  const catalogue: ApprenticeProgrammeOption[] = [];
  if (programmesResult.error) {
    problems.push(clientError('Programmes could not be loaded.', programmesResult.error));
  } else {
    for (const row of (programmesResult.data ?? []) as ProgrammeRow[]) {
      if (!row.id || !row.name?.trim()) continue;
      const option = {
        id: row.id,
        name: row.name,
        standardCode: row.standard_code?.trim() ?? "",
      };
      catalogue.push(option);
      if (row.status === "active") programmes.push(option);
    }
  }

  if (apprenticesResult.error) {
    problems.push(clientError('Apprentices could not be loaded.', apprenticesResult.error));
  } else {
    apprentices = excludeTestApprentices((apprenticesResult.data ?? []) as (ApprenticeRow & { is_test?: boolean | null })[]).map((row) =>
      mapApprenticeRow(row, catalogue),
    );
  }

  return {
    programmes,
    apprentices,
    loadError: problems.length > 0 ? problems.join(" ") : null,
  };
}

const NAME_CHECK_ERROR =
  "Apprentices could not be checked for the same name. Nothing was saved.";

/**
 * Finds apprentices with the same first and last name.
 * Comparison ignores case and extra spaces. Names are not unique, so this
 * only reports matches. It does not insert or update anything.
 * Test apprentices stay out of the warning, matching the lists.
 */
export async function findApprenticesWithSameName(
  supabase: SupabaseClient,
  firstName: string,
  lastName: string,
): Promise<{ ok: true; matches: ApprenticeNameMatch[] } | { ok: false; formError: string }> {
  const [apprenticesResult, programmesResult] = await Promise.all([
    loadApprenticeRows(supabase),
    supabase.from("programmes").select("id, name, standard_code").order("name", { ascending: true }),
  ]);

  if (apprenticesResult.error) {
    return { ok: false, formError: clientError(NAME_CHECK_ERROR, apprenticesResult.error) };
  }

  const programmes: ApprenticeProgrammeOption[] = [];
  if (!programmesResult.error) {
    for (const row of (programmesResult.data ?? []) as ProgrammeRow[]) {
      if (!row.id || !row.name?.trim()) continue;
      programmes.push({
        id: row.id,
        name: row.name.trim(),
        standardCode: row.standard_code?.trim() ?? "",
      });
    }
  }

  const matches = excludeTestApprentices(
    (apprenticesResult.data ?? []) as (ApprenticeRow & { is_test?: boolean | null })[],
  )
    .filter((row) =>
      apprenticeNamesMatch(
        { firstName, lastName },
        { firstName: row.first_name, lastName: row.last_name },
      ),
    )
    .map((row) => toNameMatch(row, programmes))
    .sort(
      (a, b) => a.createdAt.localeCompare(b.createdAt) || a.gtaId.localeCompare(b.gtaId),
    );

  return { ok: true, matches };
}

function toNameMatch(
  row: ApprenticeRow,
  programmes: readonly ApprenticeProgrammeOption[],
): ApprenticeNameMatch {
  const programme = row.programme_id
    ? programmes.find((item) => item.id === row.programme_id)
    : undefined;
  return {
    gtaId: row.gta_id,
    firstName: row.first_name,
    middleNames: row.middle_names,
    lastName: row.last_name,
    programmeName: row.programme_id
      ? programme?.name || "Programme unavailable"
      : null,
    status: row.status,
    createdAt: row.created_at,
  };
}

async function writeApprentice(supabase: SupabaseClient, body: ApprenticeInsert) {
  const { data, error } = await supabase
    .from("apprentices")
    .insert(body)
    .select(APPRENTICE_COLUMNS)
    .single();
  return {
    data,
    error: error as { code?: string; message?: string } | null,
  };
}

async function duplicateNameResult(
  supabase: SupabaseClient,
  value: ValidatedApprentice,
): Promise<AddApprenticeResult> {
  const existing = await findApprenticesWithSameName(
    supabase,
    value.firstName,
    value.lastName,
  );
  if (existing.ok && existing.matches.length > 0) {
    return { ok: false, fieldErrors: {}, formError: null, matches: existing.matches };
  }
  return {
    ok: false,
    fieldErrors: {},
    formError:
      "An apprentice with this first and last name already exists. Confirm this is a different person before adding another record.",
  };
}

/**
 * Inserts one apprentice and returns the GTA ID the database assigned.
 * The insert object has no gta_id, so next_apprentice_gta_id() supplies it.
 * A shared name is saved only by insert_apprentice_as_different_person, which
 * a direct table insert cannot forge by setting a column. Until that function
 * exists, a confirmed save uses the plain insert.
 */
export async function insertApprenticeRecord(
  supabase: SupabaseClient,
  value: ValidatedApprentice,
  options?: { confirmDifferentPerson?: boolean },
): Promise<AddApprenticeResult> {
  const base = toApprenticeInsert(value);
  let attempt: { data: unknown; error: { code?: string; message?: string } | null };
  if (options?.confirmDifferentPerson === true) {
    const confirmed = await supabase.rpc(DIFFERENT_PERSON_INSERT, {
      p_first_name: base.first_name,
      p_middle_names: base.middle_names,
      p_last_name: base.last_name,
      p_email: base.email,
      p_phone: base.phone,
      p_programme_id: base.programme_id,
      p_status: base.status,
    });
    const confirmedError = confirmed.error as { code?: string; message?: string } | null;
    if (isMissingDifferentPersonFunction(confirmedError)) {
      attempt = await writeApprentice(supabase, base);
    } else if (isUnconfirmedDuplicateNameError(confirmedError)) {
      return duplicateNameResult(supabase, value);
    } else {
      attempt = { data: confirmed.data, error: confirmedError };
    }
  } else {
    attempt = await writeApprentice(supabase, base);
  }
  if (isUnconfirmedDuplicateNameError(attempt.error)) {
    return duplicateNameResult(supabase, value);
  }

  const { data, error } = attempt;
  if (error) {
    if (error.code === "PGRST116") {
      return {
        ok: false,
        fieldErrors: {},
        formError:
          "The apprentice may have been saved, but the new GTA ID could not be read back. Refresh the list before trying again.",
      };
    }
    const explained = explainApprenticeWriteError(error);
    return { ok: false, ...explained };
  }

  const row = data as ApprenticeRow | null;
  const gtaId = row?.gta_id?.trim() ?? "";
  if (!gtaId || !row) {
    return {
      ok: false,
      fieldErrors: {},
      formError: "The apprentice could not be saved. The database did not return a GTA ID.",
    };
  }
  if (!isAssignedGtaId(gtaId)) {
    return {
      ok: false,
      fieldErrors: {},
      formError: `The database returned “${gtaId}”, which is not a GTA-NNNNNN ID.`,
    };
  }
  if (!isApprenticeStatus(row.status)) {
    return {
      ok: false,
      fieldErrors: {},
      formError: `The apprentice was saved as ${gtaId}, but the status “${row.status}” is not recognised. Refresh the list.`,
    };
  }

  return {
    ok: true,
    apprentice: {
      gtaId,
      firstName: row.first_name,
      middleNames: row.middle_names,
      lastName: row.last_name,
      email: row.email,
      phone: row.phone,
      programmeId: row.programme_id,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
  };
}
