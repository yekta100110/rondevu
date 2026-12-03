import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { StaffPermissionsEditor } from "./staff-permissions-editor";

vi.mock("@rondevu/lib/hooks/useLocale", () => ({
  useLocale: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("@rondevu/ui/components/fluid", () => ({
  triggerHaptic: vi.fn(),
}));

describe("StaffPermissionsEditor", () => {
  it("renders Staff, Assistant, and Admin roles when allowAdminRole is true", () => {
    render(
      <StaffPermissionsEditor
        staffRole="STAFF"
        onStaffRoleChange={vi.fn()}
        permissionOverrides={{}}
        onPermissionOverridesChange={vi.fn()}
        allowAdminRole={true}
      />
    );

    expect(screen.getByTestId("staff-role-option-staff")).toBeTruthy();
    expect(screen.getByTestId("staff-role-option-assistant")).toBeTruthy();
    expect(screen.getByTestId("staff-role-option-admin")).toBeTruthy();
  });

  it("hides Admin role when allowAdminRole is false", () => {
    render(
      <StaffPermissionsEditor
        staffRole="STAFF"
        onStaffRoleChange={vi.fn()}
        permissionOverrides={{}}
        onPermissionOverridesChange={vi.fn()}
        allowAdminRole={false}
      />
    );

    expect(screen.getByTestId("staff-role-option-staff")).toBeTruthy();
    expect(screen.getByTestId("staff-role-option-assistant")).toBeTruthy();
    expect(screen.queryByTestId("staff-role-option-admin")).toBeNull();
  });

  it("resets overrides when switching role to ASSISTANT", () => {
    const onStaffRoleChange = vi.fn();
    const onPermissionOverridesChange = vi.fn();
    render(
      <StaffPermissionsEditor
        staffRole="STAFF"
        onStaffRoleChange={onStaffRoleChange}
        permissionOverrides={{ canManageOwnAvailability: false }}
        onPermissionOverridesChange={onPermissionOverridesChange}
        allowAdminRole={true}
      />
    );

    fireEvent.click(screen.getByTestId("staff-role-option-assistant"));
    expect(onStaffRoleChange).toHaveBeenCalledWith("ASSISTANT");
    expect(onPermissionOverridesChange).toHaveBeenCalledWith({});
  });

  it("toggles individual permission canManageOwnAvailability as override", () => {
    const onPermissionOverridesChange = vi.fn();
    render(
      <StaffPermissionsEditor
        staffRole="STAFF"
        onStaffRoleChange={vi.fn()}
        permissionOverrides={{}}
        onPermissionOverridesChange={onPermissionOverridesChange}
        allowAdminRole={true}
      />
    );

    const toggle = screen.getByTestId("perm-toggle-canManageOwnAvailability");
    expect(toggle.getAttribute("aria-checked")).toBe("true");

    fireEvent.click(toggle);
    expect(onPermissionOverridesChange).toHaveBeenCalledWith({
      canManageOwnAvailability: false,
    });
  });

  it("automatically enables canViewFinance when canManageFinance is turned on for STAFF", () => {
    const onPermissionOverridesChange = vi.fn();
    render(
      <StaffPermissionsEditor
        staffRole="STAFF"
        onStaffRoleChange={vi.fn()}
        permissionOverrides={{}}
        onPermissionOverridesChange={onPermissionOverridesChange}
        allowAdminRole={true}
      />
    );

    fireEvent.click(screen.getByTestId("perm-toggle-canManageFinance"));
    expect(onPermissionOverridesChange).toHaveBeenCalledWith({
      canViewFinance: true,
      canManageFinance: true,
    });
  });
});
