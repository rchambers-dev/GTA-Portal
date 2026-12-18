import { notFound, permanentRedirect, redirect } from "next/navigation";
import { FeatureStubScreen } from "@/features/apprentice-lifecycle";
import {
  ApprenticeAttendanceScreen,
  DocumentsHubScreen,
  DocumentsItemScreen,
  DocumentsSectionScreen,
  ApprenticeCvBuilderScreen,
  ApprenticeDashboardScreen,
  ApprenticeOtjHoursScreen,
  ApprenticeLearningScreen,
  ApprenticeSessionDetailScreen,
  ApprenticeMessagesScreen,
  ApprenticeProgressScreen,
  ApprenticeReviewDetailScreen,
  ApprenticeReviewsScreen,
  ApprenticeSupportScreen,
  EmployerOtjApprovalsScreen,
  TutorOtjApprovalsScreen,
} from "@/features/apprentice-portal";
import {
  ApprenticeProgrammeTasksScreen,
  TutorProgrammeDeliveryScreen,
  TutorBlock1DeliveryScreen,
  TutorTaskReviewScreen,
  ManagementApprenticeRplScreen,
  ManagementApprenticeTnpScreen,
  ManagementApprenticeBragScreen,
  ManagementTaskViewScreen,
  CourseBuilderScreen,
} from "@/features/programme-delivery";
import { ProgrammeBuilderScreen } from "@/features/programme-definition";
import type { EffectiveSession } from "@/lib/portal/types";
import {
  AdministrationDashboardScreen,
  AdminEnrolmentsScreen,
  AdminCohortsScreen,
  AdminTeachingGroupsScreen,
  AdminProgrammesScreen,
  AdminUsersScreen,
  AdminStaffScreen,
} from "@/features/administration";
import { AddApprenticeScreen } from "@/features/administration/screens/AddApprenticeScreen";
import { ApprenticeLearnerScreen } from "@/features/administration/screens/ApprenticeLearnerScreen";
import { apprenticeLearnerGtaId, legacyApprenticeLocation } from "@/features/administration/domain/apprentice-tutor";
import { legacyEmployerLocation } from "@/features/administration/domain/employer-record";
import { EmployersScreen } from "@/features/administration/screens/EmployersScreen";
import { SearchScreen } from "@/features/search/screens/SearchScreen";
import { AnalyticsScreen } from "@/features/reviews/screens/AnalyticsScreen";
import { ReviewLogScreen } from "@/features/reviews/screens/ReviewLogScreen";
import { CycleScreen } from "@/features/reviews/screens/CycleScreen";
import { PlanScreen } from "@/features/reviews/screens/PlanScreen";
import { ReviewBoardScreen } from "@/features/reviews/screens/ReviewBoardScreen";
import { ClosedDaysScreen } from "@/features/calendar/screens/ClosedDaysScreen";
import { SettingsScreen } from "@/features/reviews/screens/SettingsScreen";
import { AccountScreen } from "@/features/account/screens/AccountScreen";
import { accountSettingsPath, accountTabFromReviewSettings } from "@/features/account/account-tabs";
import { ReviewStubScreen } from "@/features/reviews/screens/ReviewStubScreen";
import { OutScreen } from "@/features/reviews/screens/OutScreen";
import { ArchiveScreen } from "@/features/reviews/screens/ArchiveScreen";
import { TutorReviewsScreen } from "@/features/tutor-reviews/screens/TutorReviewsScreen";
import { OnboardingDirectory } from "@/features/administration/screens/OnboardingDirectory";
import { MarketingOverview } from "@/features/administration/screens/MarketingOverview";
import { OpenDaysArea } from "@/features/open-days/OpenDaysArea";
import { CandidatesArea } from "@/features/candidates/CandidatesArea";
import { RecruitmentGapScreen } from "@/features/administration/screens/RecruitmentGapScreen";
import { SharedDriveScreen } from "@/features/shared-drive";
import { getStandalonePorts } from "@/adapters/standalone";
import { getUnauthenticatedRedirect } from "@/lib/auth/routing";
import { assertRouteAccess } from "@/shell/guards/require-route-access";
import { isMentorStaffSession } from "@/lib/permissions/workspace";
import { EmployerDashboardScreen } from "./EmployerDashboardScreen";
import { ManagementDashboardScreen } from "./ManagementDashboardScreen";
import { resolveWorkspaceStub } from "./workspace-stubs";

/** Workspace-local stubs that duplicate shared operational queues. */
const STAFF_SHARED_REDIRECTS: Record<string, string> = {
  reviews: "/reviews?from=staff",
  interventions: "/interventions?from=staff",
  actions: "/actions?from=staff",
  "employer-concerns": "/employer-concerns?from=staff",
  "employer-contacts": "/employers?from=staff",
  // Old module catalogue — Autocare delivery is blocks + tasks now
  modules: "/staff/programme-delivery",
  "module-sign-offs": "/staff/programme-delivery",
  assessments: "/staff/programme-delivery",
  resources: "/staff/programme-delivery",
  "curriculum-feedback": "/staff/programme-delivery",
};

function searchValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function reviewSettingsPage(
  workspace: "administration" | "management",
  search?: Record<string, string | string[] | undefined>,
) {
  const moved = accountTabFromReviewSettings(searchValue(search?.tab));
  if (moved) redirect(accountSettingsPath(workspace, moved));
  return <SettingsScreen workspace={workspace} />;
}

function renderOnboarding(
  workspace: "administration" | "management",
  segment: string,
  search?: Record<string, string | string[] | undefined>,
) {
  const example = searchValue(search?.example) === "1";
  const error = searchValue(search?.error) ?? null;
  const candidatesPage =
    segment === "onboarding" ||
    segment === "onboarding/interviews" ||
    segment === "onboarding/inductions" ||
    segment === "onboarding/employers" ||
    segment === "onboarding/vacancies" ||
    segment === "onboarding/calendar" ||
    segment === "onboarding/actions" ||
    segment === "onboarding/reports" ||
    segment === "onboarding/candidates" ||
    segment.startsWith("onboarding/candidates/") ||
    segment.startsWith("onboarding/employers/");
  if (candidatesPage) {
    return (
      <CandidatesArea
        workspace={workspace}
        segment={segment}
        example={example}
        error={error}
        site={searchValue(search?.site)}
        programme={searchValue(search?.programme)}
        stage={searchValue(search?.stage)}
        employer={searchValue(search?.employer)}
        q={searchValue(search?.q)}
        deleteName={searchValue(search?.delete)}
        tab={searchValue(search?.tab)}
        date={searchValue(search?.date)}
      />
    );
  }
  const movedApprentice = legacyApprenticeLocation(workspace, segment, search);
  if (movedApprentice) permanentRedirect(movedApprentice);
  const movedEmployer = legacyEmployerLocation(workspace, segment, search);
  if (movedEmployer) permanentRedirect(movedEmployer);
  if (segment === "onboarding/directory" || segment === "onboarding/directory/apprentices") {
    return <OnboardingDirectory initialView="apprentices" />;
  }
  if (segment === "onboarding/directory/employers") {
    return <OnboardingDirectory initialView="employers" />;
  }
  return null;
}

function renderMarketing(workspace: "administration" | "management", segment: string) {
  if (segment === "marketing/open-days" || segment.startsWith("marketing/open-days/")) {
    return <OpenDaysArea workspace={workspace} segment={segment} />;
  }
  if (segment === "marketing") return <MarketingOverview workspace={workspace} />;
  if (segment === "marketing/employers") {
    return (
      <OnboardingDirectory
        initialView="employers"
        lockView
        eyebrow="Marketing & Recruitment"
        title="Employers & vacancies"
        description="These are the same example employer records as Onboarding. Vacancy places are not a separate list."
        notice="EXAMPLE DATA. Saving is disabled. Vacancy statuses, allocation, and withdrawal reopening are not built."
      />
    );
  }
  if (segment === "marketing/calendar") {
    return (
      <RecruitmentGapScreen
        eyebrow="Marketing & Recruitment"
        title="Activity calendar"
        description="The shared activity calendar is not built. This is not the programme-week calendar."
        gaps={[
          "A row would have a title, audience, date, owner, status, and notes.",
          "Participant attendance tracking is not part of this calendar.",
          "Apprentices reached is unresolved and is not shown as zero.",
        ]}
      />
    );
  }
  if (segment === "marketing/actions") {
    return (
      <RecruitmentGapScreen
        eyebrow="Marketing & Recruitment"
        title="Actions"
        description="Recruitment actions are not built. This is not the progress-mentor Action Centre."
        gaps={[
          "An action would record the decision, owner, deadline, impact check, and status.",
          "Nothing on this page sends a message or an invite.",
        ]}
      />
    );
  }
  if (segment === "marketing/settings") {
    return (
      <RecruitmentGapScreen
        eyebrow="Marketing & Recruitment"
        title="Settings"
        description="Recruitment settings are not built. This page does not change access or delete records."
        gaps={["Invites, role assignment, and permanent deletion are not available here."]}
      />
    );
  }
  return null;
}

function renderDocumentsPage(
  audience: "apprentice" | "employer",
  segment: string,
) {
  const itemMatch = /^documents\/([^/]+)\/([^/]+)$/.exec(segment);
  if (itemMatch) {
    return (
      <DocumentsItemScreen
        audience={audience}
        sectionKey={itemMatch[1]}
        reference={itemMatch[2]}
      />
    );
  }

  const sectionMatch = /^documents\/([^/]+)$/.exec(segment);
  if (sectionMatch) {
    return (
      <DocumentsSectionScreen
        audience={audience}
        sectionKey={sectionMatch[1]}
      />
    );
  }

  if (segment === "documents") {
    return <DocumentsHubScreen audience={audience} />;
  }

  return null;
}

async function renderApprenticePage(
  segment: string,
  _session: EffectiveSession,
) {
  const reviewMatch = /^reviews\/([^/]+)$/.exec(segment);
  if (reviewMatch) {
    return <ApprenticeReviewDetailScreen reviewId={reviewMatch[1]} />;
  }

  const learningSessionMatch = /^learning\/([^/]+)$/.exec(segment);
  if (learningSessionMatch) {
    return (
      <ApprenticeSessionDetailScreen sessionId={learningSessionMatch[1]} />
    );
  }

  // Retired module / CEA group-task paths.
  if (/^modules(?:\/|$)/.test(segment)) {
    redirect("/apprentice/learning");
  }
  if (/^progress\/([^/]+)$/.test(segment)) {
    redirect("/apprentice/progress");
  }
  if (/^(?:tracking|college-tasks)\/([^/]+)$/.test(segment)) {
    redirect("/apprentice/tracking");
  }

  const documentsPage = renderDocumentsPage("apprentice", segment);
  if (documentsPage) return documentsPage;

  switch (segment) {
    case "dashboard":
      return <ApprenticeDashboardScreen />;
    case "learning":
      return <ApprenticeLearningScreen />;
    case "tracking":
      return <ApprenticeProgrammeTasksScreen />;
    case "cea":
    case "personal-tracking":
    case "college-tasks":
    case "modules":
    case "assignments":
      redirect("/apprentice/learning");
    case "otj":
      return <ApprenticeOtjHoursScreen />;
    case "training-plan":
      // Legacy path — Documents hub replaces the single training-plan page.
      redirect("/apprentice/documents");
    case "evidence":
      // Legacy path — OTJ hours used to live under /apprentice/evidence.
      redirect("/apprentice/otj");
    case "progress":
      return <ApprenticeProgressScreen />;
    case "reviews":
      return <ApprenticeReviewsScreen />;
    case "attendance":
      return <ApprenticeAttendanceScreen />;
    case "support":
      return <ApprenticeSupportScreen />;
    case "cv":
      return <ApprenticeCvBuilderScreen />;
    case "messages":
      return <ApprenticeMessagesScreen />;
    default:
      return null;
  }
}

export async function renderWorkspacePage(
  workspace: string,
  slug?: string[],
  search?: Record<string, string | string[] | undefined>,
) {
  const ports = getStandalonePorts();
  const session = await ports.auth.getEffectiveSession();
  if (!session) {
    const segment = slug?.join("/") ?? "";
    const path = segment ? `/${workspace}/${segment}` : `/${workspace}`;
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(search ?? {})) {
      if (typeof value === "string") params.set(key, value);
      else if (Array.isArray(value)) {
        for (const item of value) params.append(key, item);
      }
    }
    const query = params.toString();
    redirect(getUnauthenticatedRedirect(query ? `${path}?${query}` : path));
  }

  const rawSegment = slug?.join("/") ?? "";
  const segment = rawSegment || "dashboard";
  const pathname = `/${workspace}/${segment}`;
  assertRouteAccess(session, pathname);

  const movedApprentice = legacyApprenticeLocation(workspace, segment, search);
  if (movedApprentice) permanentRedirect(movedApprentice);
  const movedEmployer = legacyEmployerLocation(workspace, segment, search);
  if (movedEmployer) permanentRedirect(movedEmployer);

  if (segment === "account") {
    return <AccountScreen tab={searchValue(search?.tab)} />;
  }

  // Learning & Progress Mentor dashboard is the Apprentice Lifecycle board.
  if (
    workspace === "staff" &&
    (segment === "dashboard" || !slug?.length) &&
    isMentorStaffSession(session)
  ) {
    redirect("/apprentices/lifecycle");
  }

  // Soft-redirect legacy staff stubs that duplicate mentor workspace pages
  if (workspace === "staff") {
    const key = slug?.[0] ?? "";
    const mentorRedirects: Record<string, string> = {
      ...STAFF_SHARED_REDIRECTS,
      progress: "/workspaces/progress-mentor/progress-monitoring?from=staff",
      messages: "/workspaces/progress-mentor/messages",
    };
    // Only mentors should land on progress-mentor routes for progress/messages
    const target =
      key === "progress" || key === "messages"
        ? isMentorStaffSession(session)
          ? mentorRedirects[key]
          : undefined
        : STAFF_SHARED_REDIRECTS[key];
    if (target) redirect(target);
  }

  if (workspace === "apprentice") {
    const page = await renderApprenticePage(segment, session);
    if (page) return page;
  }

  if (workspace === "staff" && segment === "search") {
    return (
      <SearchScreen
        workspace="staff"
        q={searchValue(search?.q)}
        filter={searchValue(search?.filter)}
        learners={searchValue(search?.learners)}
        employers={searchValue(search?.employers)}
        applicants={searchValue(search?.applicants)}
        open={searchValue(search?.open)}
      />
    );
  }

  if (workspace === "staff") {
    const learnerGtaId = apprenticeLearnerGtaId(segment);
    if (learnerGtaId) {
      return <ApprenticeLearnerScreen workspace="staff" gtaId={learnerGtaId} />;
    }
  }

  if (workspace === "staff" && segment === "employers/new") {
    return <EmployersScreen openId={searchValue(search?.open)} />;
  }

  if (workspace === "staff" && segment === "otj-approvals") {
    return <TutorOtjApprovalsScreen />;
  }

  if (
    workspace === "staff" &&
    (segment === "cea-sign-offs" || segment === "cea-sign-offs/review")
  ) {
    redirect("/staff/programme-delivery");
  }

  if (
    workspace === "employer" &&
    (segment === "cea-sign-offs" || segment === "cea-sign-offs/review")
  ) {
    redirect("/employer/dashboard");
  }

  if (workspace === "staff" && segment === "programme-delivery/block1") {
    return <TutorBlock1DeliveryScreen blockNumber={1} />;
  }

  if (workspace === "staff" && segment === "programme-delivery/block2") {
    return <TutorBlock1DeliveryScreen blockNumber={2} />;
  }

  if (workspace === "staff" && segment === "programme-delivery") {
    return <TutorProgrammeDeliveryScreen />;
  }

  const staffTaskMatch =
    workspace === "staff"
      ? /^programme-delivery\/([^/]+)$/.exec(segment)
      : null;
  if (
    staffTaskMatch &&
    staffTaskMatch[1] !== "block1" &&
    staffTaskMatch[1] !== "block2"
  ) {
    return <TutorTaskReviewScreen taskId={staffTaskMatch[1]} />;
  }

  if (workspace === "employer" && segment === "dashboard") {
    return <EmployerDashboardScreen />;
  }

  if (workspace === "employer" && segment === "messages") {
    return (
      <ApprenticeMessagesScreen
        eyebrow="Employer workspace"
        description="Message your apprentice, GTA mentor, and others in your employer scope."
      />
    );
  }

  if (workspace === "employer" && segment === "support") {
    return <ApprenticeSupportScreen audience="employer" />;
  }

  if (workspace === "employer" && segment === "attendance") {
    return <ApprenticeAttendanceScreen audience="employer" />;
  }

  if (workspace === "employer" && segment === "otj") {
    return <EmployerOtjApprovalsScreen />;
  }

  if (workspace === "employer") {
    const documentsPage = renderDocumentsPage("employer", segment);
    if (documentsPage) return documentsPage;
  }

  if (workspace === "employer" && segment === "commitments") {
    // Legacy path — Documents hub replaces employer commitments.
    redirect("/employer/documents");
  }

  if (workspace === "administration" || workspace === "management") {
    if (segment === "apprentices/new") return <AddApprenticeScreen />;
    if (segment === "employers/new") return <EmployersScreen openId={searchValue(search?.open)} />;
    const learnerGtaId = apprenticeLearnerGtaId(segment);
    if (learnerGtaId) {
      return (
        <ApprenticeLearnerScreen workspace={workspace} gtaId={learnerGtaId} />
      );
    }
  }

  if (workspace === "administration") {
    if (segment === "onboarding" || segment.startsWith("onboarding/")) {
      const onboarding = renderOnboarding("administration", segment, search);
      if (onboarding) return onboarding;
    }
    if (segment === "marketing" || segment.startsWith("marketing/")) {
      const marketing = renderMarketing("administration", segment);
      if (marketing) return marketing;
    }
    switch (segment) {
      case "dashboard":
        return <AdministrationDashboardScreen />;
      case "search":
        return (
          <SearchScreen
            workspace="administration"
            q={searchValue(search?.q)}
            filter={searchValue(search?.filter)}
            learners={searchValue(search?.learners)}
            employers={searchValue(search?.employers)}
            applicants={searchValue(search?.applicants)}
            open={searchValue(search?.open)}
          />
        );
      case "users":
        redirect("/administration/onboarding/directory/apprentices");
      case "enrolments":
        return <AdminEnrolmentsScreen />;
      case "accounts":
        return (
          <AdminUsersScreen scope="apprentice" eyebrow="Administration" />
        );
      case "employers":
        redirect("/administration/onboarding/directory/employers");
      case "programmes":
        return <AdminProgrammesScreen />;
      case "cohorts":
        return <AdminCohortsScreen />;
      case "teaching-groups":
        return <AdminTeachingGroupsScreen />;
      case "intake":
        redirect("/administration/onboarding/directory/apprentices");
      case "onboarding":
      case "onboarding/apprentices":
      case "onboarding/interviews":
      case "onboarding/apprentice":
      case "onboarding/candidates":
      case "onboarding/employer":
      case "onboarding/directory":
      case "onboarding/directory/apprentices":
      case "onboarding/directory/employers":
        return renderOnboarding("administration", segment);
      case "reviews/plan":
        return (
          <PlanScreen
            workspace="administration"
            date={searchValue(search?.date)}
            month={searchValue(search?.month)}
          />
        );
      case "reviews/board":
        return <ReviewBoardScreen workspace="administration" />;
      case "reviews/cycle":
        return <CycleScreen workspace="administration" />;
      case "reviews/out":
        return <OutScreen />;
      case "reviews/archive":
        return <ArchiveScreen />;
      case "reviews/analytics":
        return (
          <AnalyticsScreen
            workspace="administration"
            range={searchValue(search?.range)}
            tutor={searchValue(search?.tutor)}
            programme={searchValue(search?.programme)}
            employer={searchValue(search?.employer)}
            cycle={searchValue(search?.cycle)}
            view={searchValue(search?.view)}
          />
        );
      case "reviews/log":
        return (
          <ReviewLogScreen
            workspace="administration"
            q={searchValue(search?.q)}
            learner={searchValue(search?.learner)}
            tutor={searchValue(search?.tutor)}
            event={searchValue(search?.event)}
            range={searchValue(search?.range)}
            page={searchValue(search?.page)}
          />
        );
      case "reviews/tutor-reviews":
        return <TutorReviewsScreen workspace="administration" />;
      case "reviews/settings":
        return reviewSettingsPage("administration", search);
      case "staff":
        return <AdminStaffScreen eyebrow="Administration" />;
      case "shared-drive":
        return <SharedDriveScreen audience="administration" />;
      case "documents":
        redirect("/administration/shared-drive");
      case "messages":
        return (
          <ApprenticeMessagesScreen
            eyebrow="Administration"
            description="Message apprentices, employers, and GTA colleagues from the administration workspace."
          />
        );
      case "safeguarding":
        return <ApprenticeSupportScreen audience="administration" />;
      default:
        break;
    }
  }

  if (workspace === "management") {
    if (segment === "onboarding" || segment.startsWith("onboarding/")) {
      const onboarding = renderOnboarding("management", segment, search);
      if (onboarding) return onboarding;
    }
    if (segment === "marketing" || segment.startsWith("marketing/")) {
      const marketing = renderMarketing("management", segment);
      if (marketing) return marketing;
    }
    switch (segment) {
      case "dashboard":
        return <ManagementDashboardScreen />;
      case "search":
        return (
          <SearchScreen
            workspace="management"
            q={searchValue(search?.q)}
            filter={searchValue(search?.filter)}
            learners={searchValue(search?.learners)}
            employers={searchValue(search?.employers)}
            applicants={searchValue(search?.applicants)}
            open={searchValue(search?.open)}
          />
        );
      case "accounts":
        return <AdminUsersScreen scope="apprentice" eyebrow="Management" />;
      case "staff-accounts":
      case "staff":
        return <AdminStaffScreen eyebrow="Management" />;
      case "employers":
        redirect("/management/onboarding/directory/employers");
      case "programmes-records":
        return <AdminProgrammesScreen />;
      case "programme-builder":
        return <ProgrammeBuilderScreen />;
      case "course-builder":
        return <CourseBuilderScreen />;
      case "cohorts":
        return <AdminCohortsScreen />;
      case "teaching-groups":
        return <AdminTeachingGroupsScreen />;
      case "intake":
        redirect("/management/onboarding/directory/apprentices");
      case "onboarding":
      case "onboarding/apprentices":
      case "onboarding/interviews":
      case "onboarding/apprentice":
      case "onboarding/candidates":
      case "onboarding/employer":
      case "onboarding/directory":
      case "onboarding/directory/apprentices":
      case "onboarding/directory/employers":
        return renderOnboarding("management", segment);
      case "reviews/plan":
        return (
          <PlanScreen
            workspace="management"
            date={searchValue(search?.date)}
            month={searchValue(search?.month)}
          />
        );
      case "reviews/board":
        return <ReviewBoardScreen workspace="management" />;
      case "reviews/cycle":
        return <CycleScreen workspace="management" />;
      case "reviews/out":
        return <OutScreen />;
      case "reviews/archive":
        return <ArchiveScreen />;
      case "reviews/analytics":
        return (
          <AnalyticsScreen
            workspace="management"
            range={searchValue(search?.range)}
            tutor={searchValue(search?.tutor)}
            programme={searchValue(search?.programme)}
            employer={searchValue(search?.employer)}
            cycle={searchValue(search?.cycle)}
            view={searchValue(search?.view)}
          />
        );
      case "reviews/log":
        return (
          <ReviewLogScreen
            workspace="management"
            q={searchValue(search?.q)}
            learner={searchValue(search?.learner)}
            tutor={searchValue(search?.tutor)}
            event={searchValue(search?.event)}
            range={searchValue(search?.range)}
            page={searchValue(search?.page)}
          />
        );
      case "reviews/tutor-reviews":
        return <TutorReviewsScreen workspace="management" />;
      case "reviews/settings":
        return reviewSettingsPage("management", search);
      case "settings/closed-days":
        return <ClosedDaysScreen />;
      case "enrolments":
        return <AdminEnrolmentsScreen />;
      case "apprentice-funding":
      case "ksb-rpl":
        return <ManagementApprenticeRplScreen />;
      case "apprentice-tnp":
      case "tnp1":
        return <ManagementApprenticeTnpScreen />;
      case "apprentice-brag":
      case "progression-brag":
        return <ManagementApprenticeBragScreen />;
      case "shared-drive":
        return <SharedDriveScreen audience="management" />;
      case "messages":
        return (
          <ApprenticeMessagesScreen
            eyebrow="Management"
            description="Message apprentices, employers, and GTA colleagues from the management workspace."
          />
        );
      case "safeguarding":
        return <ApprenticeSupportScreen audience="management" />;
      default: {
        const bragTaskMatch = /^apprentice-brag\/task\/([^/]+)$/.exec(segment);
        if (bragTaskMatch) {
          return <ManagementTaskViewScreen taskId={bragTaskMatch[1]} />;
        }
        break;
      }
    }
  }

  if (workspace === "staff" && segment === "shared-drive") {
    return <SharedDriveScreen audience="staff" />;
  }

  if (workspace === "quality" && segment === "shared-drive") {
    return <SharedDriveScreen audience="quality" />;
  }

  if (workspace === "curriculum" && segment === "course-builder") {
    return <CourseBuilderScreen />;
  }

  // Shared safeguarding contacts page (case management not built yet).
  if (workspace === "safeguarding") {
    return <ApprenticeSupportScreen audience="administration" />;
  }

  const stub = resolveWorkspaceStub(workspace, slug);
  if (!stub) notFound();
  return <FeatureStubScreen title={stub.title} description={stub.description} />;
}
