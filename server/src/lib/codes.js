/**
 * データベースに入っているコード値と、画面に出す日本語の対応。
 *
 * Windows 版の Codes.cs と同じ内容。画面側でも同じ文言を使うため、
 * ここで定義したものを API (/api/master/codes) でそのまま渡す。
 */

export const codes = {
  roles: {
    ADMIN: '管理者',
    MANAGER: '管理職',
    STAFF: '一般',
    VIEWER: '参照のみ',
  },
  partnerTypes: {
    CUSTOMER: '顧客',
    SUPPLIER: '仕入先',
    SUBCON: '協力業者',
    TENANT: 'テナント',
    BANK: '金融機関',
    OWNER: 'オーナー',
  },
  itemCategories: {
    HOUSE: '住宅商品',
    OPTION: 'オプション',
    LAND: '土地',
    RENT: '賃料',
    FEE: '各種費用',
    CARE: '介護サービス',
    REPAIR: 'メンテナンス',
    OTHER: 'その他',
  },
  accountTypes: {
    ASSET: '資産',
    LIABILITY: '負債',
    EQUITY: '純資産',
    REVENUE: '収益',
    EXPENSE: '費用',
  },
  approvalStatuses: {
    PENDING: '承認待ち',
    APPROVED: '承認済',
    REJECTED: '否認',
    CANCELED: '取下げ',
  },
  approvalActions: {
    REQUEST: '申請',
    APPROVE: '承認',
    REJECT: '否認',
    CANCEL: '取下げ',
  },
  targetTypes: {
    CONTRACT: '売買契約',
    PURCHASE: '発注',
    BUDGET: '実行予算',
    DEVELOP: '開発プロジェクト',
    TENANT: 'テナント契約',
    LEASE: '賃貸借契約',
    CARE: '施設入居契約',
    REPAIR: '補修工事',
  },
  costTypes: {
    LAND: '土地',
    MATERIAL: '材料費',
    LABOR: '労務費',
    OUTSOURCE: '外注費',
    EXPENSE: '経費',
    OTHER: 'その他',
  },

  /*-------------------- 会計 --------------------*/
  invoiceStatuses: {
    OPEN: '未入金',
    PARTIAL: '一部入金',
    PAID: '入金済',
    CANCELED: '取消',
  },
  payableStatuses: {
    OPEN: '未払',
    PARTIAL: '一部支払',
    PAID: '支払済',
    CANCELED: '取消',
  },
  paymentMethods: {
    TRANSFER: '振込',
    CASH: '現金',
    DEBIT: '口座振替',
    CHECK: '小切手',
  },
  invoiceSources: {
    CONTRACT: '売買契約',
    TENANT: 'テナント賃料',
    LEASE: '賃料',
    CARE: '施設利用料',
    REPAIR: '補修工事',
    INSPECTION: '定期点検',
    OTHER: 'その他',
  },

  /*-------------------- ① 戸建 --------------------*/
  lotStatuses: {
    PLAN: '計画中',
    SELLING: '販売中',
    RESERVED: '申込あり',
    CONTRACTED: '契約済',
    BUILDING: '建築中',
    DELIVERED: '引渡し済',
  },
  saleTypes: {
    BUILT: '建売',
    ORDER: '注文',
    LANDONLY: '土地のみ',
  },
  subdivisionStatuses: {
    PLAN: '計画中',
    SELLING: '販売中',
    CLOSED: '完売',
  },
  landStatuses: {
    PLAN: '検討中',
    CONTRACTED: '契約済',
    SETTLED: '決済済',
  },
  leadSources: {
    WEB: '自社サイト',
    EVENT: 'イベント・展示場',
    REFERRAL: '紹介',
    PORTAL: '住宅ポータル',
    WALKIN: '飛び込み来場',
  },
  leadStatuses: {
    OPEN: '追客中',
    NEGOTIATE: '商談中',
    CONTRACTED: '成約',
    LOST: '失注',
  },
  visitTypes: {
    SHOWROOM: '展示場来場',
    SITE: '現地案内',
    ONLINE: 'オンライン商談',
    CALL: '電話',
    VISIT: '訪問',
  },
  contractStatuses: {
    DRAFT: '作成中',
    PENDING: '承認待ち',
    APPROVED: '承認済',
    DELIVERED: '引渡し済',
    CANCELED: '解約',
  },
  contractTypes: {
    SALE: '売買契約',
    BUILD: '建築請負契約',
  },
  scheduleTypes: {
    DEPOSIT: '手付金',
    INTERIM: '中間金',
    FINAL: '最終金',
    LOAN: 'ローン実行',
    OPTION: 'オプション精算',
  },
  scheduleStatuses: {
    PLAN: '予定',
    BILLED: '請求済',
    RECEIVED: '入金済',
  },
  constructionStatuses: {
    PLAN: '着工前',
    STARTED: '施工中',
    INSPECTION: '検査中',
    COMPLETED: '完成',
  },
  purchaseStatuses: {
    DRAFT: '作成中',
    PENDING: '承認待ち',
    APPROVED: '承認済',
    DELIVERED: '納品済',
    CLOSED: '完了',
    CANCELED: '取消',
  },
  budgetStatuses: {
    DRAFT: '作成中',
    PENDING: '承認待ち',
    APPROVED: '承認済',
  },

  /*-------------------- ② モール開発 --------------------*/
  devStatuses: {
    PLAN: '構想',
    PENDING: '承認待ち',
    APPROVED: '承認済',
    LAND: '用地取得中',
    DESIGN: '設計中',
    BUILDING: '施工中',
    OPENED: '開業済',
    CLOSED: '終了',
  },
  fundingTypes: {
    LOAN: '借入',
    BOND: '社債',
    EQUITY: '出資',
    SUBSIDY: '補助金',
    INTERNAL: '自己資金',
  },
  fundingStatuses: {
    PLAN: '計画',
    EXECUTED: '実行済',
    REPAID: '返済完了',
  },
  unitStatuses: {
    VACANT: '空き',
    OCCUPIED: '入居中',
    RESERVED: '契約手続中',
    CLOSED: '閉鎖',
  },
  tenantStatuses: {
    DRAFT: '作成中',
    PENDING: '承認待ち',
    APPROVED: '承認済',
    ACTIVE: '契約中',
    TERMINATED: '解約済',
  },
  phaseStatuses: {
    PLAN: '予定',
    WORKING: '進行中',
    DONE: '完了',
  },

  /*-------------------- ③ 賃貸 --------------------*/
  buildingTypes: {
    APARTMENT: 'アパート',
    MANSION: 'マンション',
    HOUSE: '戸建賃貸',
    OFFICE: '事務所',
  },
  manageTypes: {
    OWNED: '自社保有',
    SUBLEASE: 'サブリース',
    MANAGE: '管理受託',
  },
  roomStatuses: {
    VACANT: '空室',
    OCCUPIED: '入居中',
    RESERVED: '申込あり',
    REPAIR: '原状回復中',
  },
  screeningResults: {
    PENDING: '審査中',
    PASSED: '承認',
    REJECTED: '否決',
  },
  leaseStatuses: {
    DRAFT: '作成中',
    PENDING: '承認待ち',
    APPROVED: '承認済',
    ACTIVE: '入居中',
    TERMINATED: '解約済',
  },
  terminationStatuses: {
    NOTICE: '解約予告',
    MOVEOUT: '退去済',
    SETTLED: '精算済',
  },

  /*-------------------- ④ 高齢者施設 --------------------*/
  facilityTypes: {
    SERVICED: 'サービス付き高齢者向け住宅',
    PAID_NURSING: '介護付有料老人ホーム',
    PAID_RESID: '住宅型有料老人ホーム',
    GROUP_HOME: 'グループホーム',
  },
  careRoomTypes: {
    SINGLE: '個室',
    COUPLE: '夫婦室',
    CARE: '介護居室',
  },
  careLevels: {
    SELF: '自立',
    SUPPORT1: '要支援1',
    SUPPORT2: '要支援2',
    CARE1: '要介護1',
    CARE2: '要介護2',
    CARE3: '要介護3',
    CARE4: '要介護4',
    CARE5: '要介護5',
  },
  residentStatuses: {
    ACTIVE: '入居中',
    LEFT: '退去',
    DECEASED: '逝去',
  },
  careServiceTypes: {
    INSURED: '介護保険',
    PRIVATE: '自費',
  },
  shiftTypes: {
    DAY: '日勤',
    EVENING: '遅番',
    NIGHT: '夜勤',
    OFF: '休み',
  },

  /*-------------------- ⑤ アフター --------------------*/
  inspectionStatuses: {
    SCHEDULED: '予定',
    CONTACTED: '日程調整中',
    DONE: '実施済',
    SKIPPED: '見送り',
  },
  checkResults: {
    OK: '異常なし',
    NG: '要是正',
    NA: '対象外',
  },
  receiveTypes: {
    CALL: '電話',
    WEB: 'Web受付',
    INSPECTION: '点検時',
    VISIT: '訪問時',
  },
  severities: {
    HIGH: '高',
    MIDDLE: '中',
    LOW: '低',
  },
  defectStatuses: {
    RECEIVED: '受付',
    SURVEY: '調査中',
    REPAIRING: '補修中',
    DONE: '完了',
    REJECTED: '対象外',
  },
  repairStatuses: {
    DRAFT: '作成中',
    PENDING: '承認待ち',
    APPROVED: '承認済',
    WORKING: '施工中',
    COMPLETED: '完了',
    CANCELED: '取消',
  },
};

/** コードを日本語にする。未知のコードはそのまま返して情報を落とさない。 */
export function name(table, code) {
  if (code === null || code === undefined) return '';
  return codes[table]?.[code] ?? String(code);
}

/** 点検項目の標準の部位。 */
export const STANDARD_CHECK_PARTS = [
  '基礎・構造', '外壁・屋根', '床・建具', '内装仕上げ', '給排水設備', '電気設備', '防蟻',
];

/** 戸建の標準工程 (着工日からの経過日数と、その時点の進捗率)。 */
export const STANDARD_STEPS = [
  { stepNo: 1, stepName: '地盤調査・改良', offsetDays: 0, rate: 10 },
  { stepNo: 2, stepName: '基礎工事', offsetDays: 10, rate: 25 },
  { stepNo: 3, stepName: '建方・上棟', offsetDays: 35, rate: 45 },
  { stepNo: 4, stepName: '屋根・外壁', offsetDays: 55, rate: 60 },
  { stepNo: 5, stepName: 'サッシ・断熱', offsetDays: 70, rate: 70 },
  { stepNo: 6, stepName: '内装造作', offsetDays: 90, rate: 85 },
  { stepNo: 7, stepName: '設備・電気', offsetDays: 105, rate: 93 },
  { stepNo: 8, stepName: '完了検査・引渡準備', offsetDays: 118, rate: 100 },
];

/** 大規模商業施設開発の標準フェーズ (開業予定日からの月数と、投資額に対する割合)。 */
export const STANDARD_PHASES = [
  { stepNo: 1, phaseName: '用地取得', startOffset: -48, endOffset: -42, ratio: 0.42 },
  { stepNo: 2, phaseName: '基本設計', startOffset: -42, endOffset: -36, ratio: 0.03 },
  { stepNo: 3, phaseName: '実施設計・確認申請', startOffset: -36, endOffset: -30, ratio: 0.04 },
  { stepNo: 4, phaseName: '造成・基礎工事', startOffset: -30, endOffset: -20, ratio: 0.12 },
  { stepNo: 5, phaseName: '本体施工', startOffset: -20, endOffset: -6, ratio: 0.32 },
  { stepNo: 6, phaseName: 'テナント工事', startOffset: -6, endOffset: -1, ratio: 0.05 },
  { stepNo: 7, phaseName: '開業準備', startOffset: -3, endOffset: 0, ratio: 0.02 },
];

/** 戸建の標準の資金計画。 */
export const STANDARD_SCHEDULE = [
  { paymentType: 'DEPOSIT', offsetDays: 0, ratio: 0.10, note: '契約時手付金' },
  { paymentType: 'INTERIM', offsetDays: 45, ratio: 0.30, note: '着工金' },
  { paymentType: 'INTERIM', offsetDays: 105, ratio: 0.30, note: '上棟金' },
  { paymentType: 'FINAL', offsetDays: 170, ratio: 0.30, note: '引渡し時最終金 (ローン実行)' },
];

/** 実行予算の標準の内訳。 */
export const STANDARD_BUDGET_LINES = [
  { costType: 'MATERIAL', description: '構造材・建材一式', ratio: 0.28 },
  { costType: 'OUTSOURCE', description: '基礎工事', ratio: 0.12 },
  { costType: 'OUTSOURCE', description: '大工工事', ratio: 0.22 },
  { costType: 'OUTSOURCE', description: '内装仕上工事', ratio: 0.14 },
  { costType: 'OUTSOURCE', description: '設備・電気工事', ratio: 0.13 },
  { costType: 'OUTSOURCE', description: '外構工事', ratio: 0.06 },
  { costType: 'EXPENSE', description: '現場経費・諸経費', ratio: 0.05 },
];
