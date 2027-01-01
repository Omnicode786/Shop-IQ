import { getServerCopy } from "@/lib/i18n/server";
import { WorkSummary } from "@/components/workspace/work-summary";
import { UserCog } from "lucide-react";
import { CrudManager } from "@/components/workspace/crud-manager";
import { MetricCard } from "@/components/workspace/metric-card";
import { ModuleHero, ModuleInsightPanel } from "@/components/workspace/module-hero";
import { SectionHeader } from "@/components/workspace/section-header";
import { getCurrentUser } from "@/lib/auth";
import { can, canCreateStaffRole, canManageStaffMember } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { contains, dateRange, paginationMeta, readTableState, type TableSearchParams } from "@/lib/table-pagination";
import { formatDate, toPlain } from "@/lib/utils";

export default async function StaffPage({ searchParams: pendingParams }: { searchParams?: Promise<TableSearchParams> }) {
  const t = await getServerCopy();
  const searchParams = await pendingParams;
  const user = await getCurrentUser();
  const table = readTableState(searchParams);
  const staffFilters: any[] = [];
  if (table.query) {
    staffFilters.push({
      OR: [
        { name: contains(table.query) },
        { email: contains(table.query) },
        { phone: contains(table.query) },
        { designation: contains(table.query) },
        { cnic: contains(table.query) },
        { shift: contains(table.query) },
        { branchArea: contains(table.query) }
      ]
    });
  }
  if (table.status) staffFilters.push({ status: table.status });
  if (table.facet) staffFilters.push({ role: table.facet });
  const staffDateRange = dateRange("createdAt", table.dateFrom, table.dateTo);
  if (staffDateRange) staffFilters.push(staffDateRange);
  const staffWhere = { shopId: user!.shopId, ...(staffFilters.length ? { AND: staffFilters } : {}) };
  const staffSelect = { id: true, name: true, email: true, role: true, status: true, designation: true, phone: true, cnic: true, shift: true, branchArea: true, joiningDate: true, createdAt: true };
  const [staffRaw, staffTotal, totalMembers, activeMembers, managerMembers, adminMembers, staffMembers] = await Promise.all([
    prisma.user.findMany({ where: staffWhere, orderBy: { createdAt: "desc" }, skip: table.skip, take: table.take, select: staffSelect }),
    prisma.user.count({ where: staffWhere }),
    prisma.user.count({ where: { shopId: user!.shopId } }),
    prisma.user.count({ where: { shopId: user!.shopId, status: "ACTIVE" } }),
    prisma.user.count({ where: { shopId: user!.shopId, role: "MANAGER" } }),
    prisma.user.count({ where: { shopId: user!.shopId, role: "ADMIN" } }),
    prisma.user.count({ where: { shopId: user!.shopId, role: "STAFF" } })
  ]);
  const staff = toPlain(staffRaw).map((member: any) => ({ ...member, joinedDisplay: formatDate(member.joiningDate || member.createdAt), password: "", canManage: canManageStaffMember(user?.role, member.role, member.id, user?.id) }));
  const roleOptions = (["ADMIN", "MANAGER", "STAFF"] as const)
    .filter((role) => canCreateStaffRole(user?.role, role))
    .map((role) => ({ label: role === "ADMIN" ? t("Admin") : role === "MANAGER" ? t("Manager") : t("Staff"), value: role }));

  return (
    <>
      <SectionHeader title="Team" description={t("Add people and manage their access.")} />
      <WorkSummary>
      <div className="module-command-grid">
        <ModuleHero
          eyebrow="Team"
          title={t("Access control studio")}
          description={t("Invite staff, assign roles, maintain contact information and suspend access with manager/admin guardrails.")}
          icon={UserCog}
          badge={t("Role based")}
          stats={[
            { label: t("Members"), value: totalMembers },
            { label: t("Active"), value: activeMembers },
            { label: "Managers", value: managerMembers }
          ]}
        />
        <ModuleInsightPanel
          title={t("Role coverage")}
          description={t("Admins can manage all roles; managers can add and maintain staff accounts without elevating privileges.")}
          icon={UserCog}
          insights={[
            { label: "Admins", value: adminMembers },
            { label: "Managers", value: managerMembers },
            { label: t("Staff"), value: staffMembers }
          ]}
        />
      </div>
      <div className="mt-6">
        <MetricCard icon={UserCog} title={t("Team members")} value={totalMembers} />
      </div>
      </WorkSummary>
      <div className="mt-6">
        <CrudManager
          title={t("Team members")}
          description={t("Admins can manage all roles. Managers can add and maintain staff accounts.")}
          endpoint="/api/staff"
          rows={staff}
          pagination={paginationMeta(table, staffTotal)}
          filterConfig={{
            statusKey: "status",
            statusOptions: ["ACTIVE", "INVITED", "SUSPENDED"],
            facetKey: "role",
            facetLabel: t("Role"),
            facetOptions: ["ADMIN", "MANAGER", "STAFF"],
            dateKey: "createdAt",
            dateLabel: t("Created")
          }}
          fields={[
            { key: "name", label: t("Name"), required: true },
            { key: "email", label: "Email", type: "email", required: true },
            { key: "password", label: t("Temporary password"), type: "password", placeholder: t("Choose a unique password (8+ characters)") },
            { key: "role", label: t("Role"), type: "select", required: true, defaultValue: roleOptions[0]?.value || "STAFF", options: roleOptions },
            { key: "status", label: t("Status"), type: "select", defaultValue: "ACTIVE", options: [{ label: t("Active"), value: "ACTIVE" }, { label: t("Invited"), value: "INVITED" }, { label: t("Suspended"), value: "SUSPENDED" }] },
            { key: "designation", label: t("Designation") },
            { key: "phone", label: "Phone" },
            { key: "cnic", label: "CNIC" },
            { key: "shift", label: t("Shift"), type: "select", options: [{ label: t("Morning"), value: "Morning" }, { label: t("Evening"), value: "Evening" }, { label: t("Closing"), value: "Closing" }, { label: t("Flexible"), value: "Flexible" }] },
            { key: "branchArea", label: t("Branch area") }
          ]}
          columns={[
            { key: "name", label: t("Name") },
            { key: "email", label: "Email" },
            { key: "role", label: t("Role") },
            { key: "status", label: t("Status") },
            { key: "designation", label: t("Designation") },
            { key: "shift", label: t("Shift") },
            { key: "branchArea", label: t("Branch area") },
            { key: "joinedDisplay", label: t("Joined") }
          ]}
          canCreate={can(user?.role, "staff", "create")}
          canUpdate={can(user?.role, "staff", "update")}
          canDelete={can(user?.role, "staff", "delete")}
          canUpdateRowKey="canManage"
          canDeleteRowKey="canManage"
          createLabel={t("Add member")}
          deleteLabel={t("Suspend")}
          deleteVerb={t("Suspend")}
        />
      </div>
    </>
  );
}
