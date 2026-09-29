/**
 * 機能コードと画面の対応。
 *
 * 機能コードは Windows 版 (m_feature) と同じものを使う。
 * メニューに出るかどうかは、ログインした人の権限 (CanView) で決まる。
 */

import { Dashboard } from './views/Dashboard.jsx';
import { ApprovalView } from './views/Approval.jsx';
import * as H from './views/HousingViews.jsx';
import * as D from './views/DevelopmentViews.jsx';
import * as R from './views/RentalViews.jsx';
import * as C from './views/CareViews.jsx';
import * as A from './views/AfterViews.jsx';
import * as K from './views/AccountingViews.jsx';
import * as M from './views/MasterViews.jsx';

/** 画面 1 つ分。path はブラウザの URL、component は中身。 */
export const FEATURES = [
  { code: 'DASHBOARD', path: '/', component: Dashboard },
  { code: 'APPROVAL', path: '/approval', component: ApprovalView },

  { code: 'LAND', path: '/housing/lands', component: H.LandView },
  { code: 'SUBDIVISION', path: '/housing/subdivisions', component: H.SubdivisionView },
  { code: 'LOT', path: '/housing/lots', component: H.LotView },
  { code: 'LEAD', path: '/housing/leads', component: H.LeadView },
  { code: 'SALES_CONTRACT', path: '/housing/contracts', component: H.SalesContractView },
  { code: 'CONSTRUCTION', path: '/housing/constructions', component: H.ConstructionView },
  { code: 'BUDGET', path: '/housing/budgets', component: H.BudgetView },
  { code: 'PURCHASE', path: '/housing/orders', component: H.PurchaseView },
  { code: 'HANDOVER', path: '/housing/handovers', component: H.HandoverView },

  { code: 'DEV_PROJECT', path: '/development/projects', component: D.DevProjectView },
  { code: 'DEV_FUNDING', path: '/development/fundings', component: D.FundingView },
  { code: 'MALL', path: '/development/malls', component: D.MallView },
  { code: 'TENANT', path: '/development/tenants', component: D.TenantView },
  { code: 'TENANT_SALES', path: '/development/tenant-sales', component: D.TenantSalesView },

  { code: 'BUILDING', path: '/rental/buildings', component: R.BuildingView },
  { code: 'RENTAL_APP', path: '/rental/applications', component: R.RentalApplicationView },
  { code: 'LEASE', path: '/rental/leases', component: R.LeaseView },
  { code: 'LEASE_BILLING', path: '/rental/billings', component: R.LeaseBillingView },
  { code: 'TERMINATION', path: '/rental/terminations', component: R.TerminationView },

  { code: 'FACILITY', path: '/care/facilities', component: C.FacilityView },
  { code: 'RESIDENT', path: '/care/residents', component: C.ResidentView },
  { code: 'CARE_CONTRACT', path: '/care/contracts', component: C.CareContractView },
  { code: 'CARE_USAGE', path: '/care/usages', component: C.CareUsageView },
  { code: 'CARE_BILLING', path: '/care/billings', component: C.CareBillingView },
  { code: 'SHIFT', path: '/care/shifts', component: C.ShiftView },

  { code: 'PROPERTY', path: '/after/properties', component: A.PropertyView },
  { code: 'WARRANTY', path: '/after/warranties', component: A.WarrantyView },
  { code: 'INSPECTION', path: '/after/inspections', component: A.InspectionView },
  { code: 'DEFECT', path: '/after/defects', component: A.DefectView },
  { code: 'REPAIR', path: '/after/repairs', component: A.RepairView },

  { code: 'INVOICE', path: '/accounting/invoices', component: K.InvoiceView },
  { code: 'RECEIPT', path: '/accounting/receipts', component: K.ReceiptView },
  { code: 'PAYABLE', path: '/accounting/payables', component: K.PayableView },
  { code: 'JOURNAL', path: '/accounting/journals', component: K.JournalView },
  { code: 'REPORT', path: '/accounting/reports', component: K.ReportView },

  { code: 'M_PARTNER', path: '/master/partners', component: M.PartnerView },
  { code: 'M_ITEM', path: '/master/items', component: M.ItemView },
  { code: 'M_USER', path: '/master/users', component: M.UserView },
  { code: 'M_DEPARTMENT', path: '/master/departments', component: M.DepartmentView },
  { code: 'M_ACCOUNT', path: '/master/accounts', component: M.AccountView },
  { code: 'AUDIT', path: '/master/audit', component: M.AuditView },
];

export const FEATURE_BY_CODE = Object.fromEntries(FEATURES.map((f) => [f.code, f]));

/** 左のメニューの並び。Windows 版の TreeView と同じ区分にしてある。 */
export const MENU = [
  { title: '共通', codes: ['DASHBOARD', 'APPROVAL'] },
  { title: '① 戸建住宅販売', codes: ['LAND', 'SUBDIVISION', 'LOT', 'LEAD', 'SALES_CONTRACT', 'CONSTRUCTION', 'BUDGET', 'PURCHASE', 'HANDOVER'] },
  { title: '② 大型モール開発', codes: ['DEV_PROJECT', 'DEV_FUNDING', 'MALL', 'TENANT', 'TENANT_SALES'] },
  { title: '③ 賃貸', codes: ['BUILDING', 'RENTAL_APP', 'LEASE', 'LEASE_BILLING', 'TERMINATION'] },
  { title: '④ 高齢者施設管理', codes: ['FACILITY', 'RESIDENT', 'CARE_CONTRACT', 'CARE_USAGE', 'CARE_BILLING', 'SHIFT'] },
  { title: '⑤ アフター定期メンテナンス', codes: ['PROPERTY', 'WARRANTY', 'INSPECTION', 'DEFECT', 'REPAIR'] },
  { title: '会計', codes: ['INVOICE', 'RECEIPT', 'PAYABLE', 'JOURNAL', 'REPORT'] },
  { title: 'マスタ・管理', codes: ['M_PARTNER', 'M_ITEM', 'M_USER', 'M_DEPARTMENT', 'M_ACCOUNT', 'AUDIT'] },
];

/** ダッシュボードの「今日やること」から飛ぶ先。 */
export function pathOfFeature(code) {
  return FEATURE_BY_CODE[code]?.path ?? '/';
}
