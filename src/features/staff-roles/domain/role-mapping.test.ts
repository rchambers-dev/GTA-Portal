import { describe, expect, it } from "vitest";
import {
  mappingForBaseRole,
  mappingForOption,
  optionForBaseRole,
} from "./role-mapping";

describe("staff role mapping", () => {
  it("maps the three UI options onto profiles.base_role and workspace", () => {
    expect(mappingForOption("Management")).toEqual({
      option: "Management",
      baseRole: "Management",
      workspace: "management",
    });
    expect(mappingForOption("Admin")).toEqual({
      option: "Admin",
      baseRole: "Administrator",
      workspace: "administration",
    });
    expect(mappingForOption("Staff")).toEqual({
      option: "Staff",
      baseRole: "Tutor",
      workspace: "staff",
    });
  });

  it("maps stored base roles back to the UI labels", () => {
    expect(optionForBaseRole("Management")).toBe("Management");
    expect(optionForBaseRole("Administrator")).toBe("Admin");
    expect(optionForBaseRole("Tutor")).toBe("Staff");
    expect(optionForBaseRole("Quality")).toBeNull();
    expect(mappingForBaseRole("Administrator")?.workspace).toBe("administration");
  });
});
