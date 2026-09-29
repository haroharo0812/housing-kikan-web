/**
 * 取引先・商品・勘定科目・部門・利用者といった、事業をまたいで使うマスタ。
 * Windows 版の MasterService.cs に対応する。
 */

import { db } from '../db/index.js';
import { bool, dateTime, int, intOrNull, num, str, text } from '../db/values.js';
import { BusinessError } from '../lib/errors.js';
import * as password from '../lib/password.js';

/*================ 自社情報 ================*/

export async function systemConfig() {
  const r = await db.first('SELECT TOP (1) * FROM dbo.m_system_config ORDER BY ConfigId;');
  if (!r) return null;
  return {
    configId: int(r.ConfigId),
    companyName: text(r.CompanyName),
    companyKana: str(r.CompanyKana),
    postalCode: str(r.PostalCode),
    address: str(r.Address),
    tel: str(r.Tel),
    invoiceRegNo: str(r.InvoiceRegNo),
    fiscalStartMonth: int(r.FiscalStartMonth) || 4,
  };
}

/*================ 事業セグメント ================*/

export async function segments(activeOnly = true) {
  const rows = await db.query(
    `SELECT * FROM dbo.m_segment ${activeOnly ? 'WHERE IsActive = 1' : ''} ORDER BY SortOrder;`);
  return rows.map((r) => ({
    segmentCode: text(r.SegmentCode),
    segmentName: text(r.SegmentName),
    shortName: text(r.ShortName),
    sortOrder: int(r.SortOrder),
    isActive: bool(r.IsActive),
  }));
}

/*================ 部門 ================*/

export async function departments(activeOnly = true) {
  const rows = await db.query(
    `SELECT * FROM dbo.m_department ${activeOnly ? 'WHERE IsActive = 1' : ''}
     ORDER BY SortOrder, DepartmentCode;`);
  return rows.map(shapeDepartment);
}

function shapeDepartment(r) {
  return {
    departmentId: int(r.DepartmentId),
    departmentCode: text(r.DepartmentCode),
    departmentName: text(r.DepartmentName),
    segmentCode: str(r.SegmentCode),
    parentId: intOrNull(r.ParentId),
    sortOrder: int(r.SortOrder),
    isActive: bool(r.IsActive),
  };
}

export async function saveDepartment(d) {
  if (!d.departmentCode || !d.departmentName) {
    throw new BusinessError('部門コードと部門名は必須です。');
  }

  if (!d.departmentId) {
    return db.transaction(async (tx) => {
      const id = await tx.scalar(
        `INSERT INTO dbo.m_department (DepartmentCode, DepartmentName, SegmentCode, ParentId, SortOrder, IsActive)
         VALUES (@Code, @Name, @Segment, @Parent, @Sort, @Active);
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
        {
          Code: d.departmentCode, Name: d.departmentName, Segment: d.segmentCode ?? null,
          Parent: d.parentId ?? null, Sort: d.sortOrder ?? 0, Active: d.isActive !== false,
        });
      return int(id);
    });
  }

  await db.execute(
    `UPDATE dbo.m_department
     SET DepartmentCode = @Code, DepartmentName = @Name, SegmentCode = @Segment,
         ParentId = @Parent, SortOrder = @Sort, IsActive = @Active
     WHERE DepartmentId = @Id;`,
    {
      Code: d.departmentCode, Name: d.departmentName, Segment: d.segmentCode ?? null,
      Parent: d.parentId ?? null, Sort: d.sortOrder ?? 0, Active: d.isActive !== false,
      Id: d.departmentId,
    });
  return d.departmentId;
}

/*================ 利用者 ================*/

const USER_SELECT = `
SELECT u.*, ISNULL(d.DepartmentName, N'') AS DepartmentName
FROM dbo.m_user u
LEFT JOIN dbo.m_department d ON d.DepartmentId = u.DepartmentId`;

export function shapeUser(r) {
  return {
    userId: int(r.UserId),
    loginId: text(r.LoginId),
    userName: text(r.UserName),
    userKana: str(r.UserKana),
    departmentId: intOrNull(r.DepartmentId),
    departmentName: text(r.DepartmentName),
    roleCode: text(r.RoleCode),
    email: str(r.Email),
    approvalLimit: num(r.ApprovalLimit),
    isActive: bool(r.IsActive),
    lastLoginAt: dateTime(r.LastLoginAt),
  };
}

export async function users(activeOnly = false) {
  const rows = await db.query(
    `${USER_SELECT} ${activeOnly ? 'WHERE u.IsActive = 1' : ''} ORDER BY u.LoginId;`);
  return rows.map(shapeUser);
}

export async function getUser(userId) {
  const r = await db.first(`${USER_SELECT} WHERE u.UserId = @Id;`, { Id: userId });
  return r ? shapeUser(r) : null;
}

/** 利用者の登録・更新。新規登録のときだけ初期パスワードが要る。 */
export async function saveUser(u, initialPassword = null) {
  if (!u.loginId || !u.userName) throw new BusinessError('ログインIDと氏名は必須です。');

  if (!u.userId) {
    const strength = password.validateStrength(initialPassword ?? '');
    if (strength) throw new BusinessError(strength);

    const exists = await db.scalar(
      'SELECT COUNT(*) AS C FROM dbo.m_user WHERE LoginId = @LoginId;', { LoginId: u.loginId });
    if (int(exists) > 0) throw new BusinessError('そのログインIDは既に使われています。');

    return db.transaction(async (tx) => {
      const id = await tx.scalar(
        `INSERT INTO dbo.m_user
           (LoginId, UserName, UserKana, PasswordHash, DepartmentId, RoleCode, Email, ApprovalLimit, IsActive)
         VALUES (@LoginId, @Name, @Kana, @Hash, @Dept, @Role, @Email, @Limit, @Active);
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
        {
          LoginId: u.loginId, Name: u.userName, Kana: u.userKana ?? null,
          Hash: password.create(initialPassword), Dept: u.departmentId ?? null,
          Role: u.roleCode || 'STAFF', Email: u.email ?? null,
          Limit: u.approvalLimit ?? 0, Active: u.isActive !== false,
        });
      return int(id);
    });
  }

  await db.execute(
    `UPDATE dbo.m_user
     SET LoginId = @LoginId, UserName = @Name, UserKana = @Kana, DepartmentId = @Dept,
         RoleCode = @Role, Email = @Email, ApprovalLimit = @Limit, IsActive = @Active
     WHERE UserId = @Id;`,
    {
      LoginId: u.loginId, Name: u.userName, Kana: u.userKana ?? null,
      Dept: u.departmentId ?? null, Role: u.roleCode || 'STAFF', Email: u.email ?? null,
      Limit: u.approvalLimit ?? 0, Active: u.isActive !== false, Id: u.userId,
    });
  return u.userId;
}

/*================ 取引先 ================*/

export function shapePartner(r) {
  return {
    partnerId: int(r.PartnerId),
    partnerCode: text(r.PartnerCode),
    partnerName: text(r.PartnerName),
    partnerKana: str(r.PartnerKana),
    partnerType: text(r.PartnerType),
    isIndividual: bool(r.IsIndividual),
    postalCode: str(r.PostalCode),
    address: str(r.Address),
    tel: str(r.Tel),
    email: str(r.Email),
    contactName: str(r.ContactName),
    invoiceRegNo: str(r.InvoiceRegNo),
    closingDay: int(r.ClosingDay),
    paymentMonths: int(r.PaymentMonths),
    paymentDay: int(r.PaymentDay),
    bankName: str(r.BankName),
    branchName: str(r.BranchName),
    accountNumber: str(r.AccountNumber),
    accountHolder: str(r.AccountHolder),
    remarks: str(r.Remarks),
    isActive: bool(r.IsActive),
  };
}

export async function partners({ partnerType = null, keyword = null, activeOnly = true } = {}) {
  const rows = await db.query(
    `SELECT * FROM dbo.m_partner
     WHERE (@Type IS NULL OR PartnerType = @Type)
       AND (@Active = 0 OR IsActive = 1)
       AND (@Kw IS NULL OR PartnerName LIKE @Kw OR PartnerKana LIKE @Kw OR PartnerCode LIKE @Kw)
     ORDER BY PartnerCode;`,
    { Type: partnerType, Active: activeOnly ? 1 : 0, Kw: keyword ? `%${keyword}%` : null });
  return rows.map(shapePartner);
}

export async function getPartner(partnerId) {
  const r = await db.first('SELECT * FROM dbo.m_partner WHERE PartnerId = @Id;', { Id: partnerId });
  return r ? shapePartner(r) : null;
}

/**
 * 取引先コードの自動採番。種別ごとの頭文字 + 4 桁。
 * 手で付けたコードと混ざっても衝突しないよう、既存の最大値の次を取る。
 */
export async function nextPartnerCode(partnerType) {
  const prefix = {
    CUSTOMER: 'C', SUPPLIER: 'S', SUBCON: 'S', TENANT: 'T', BANK: 'B', OWNER: 'O',
  }[partnerType] ?? 'P';

  const max = await db.scalar(
    `SELECT MAX(TRY_CAST(SUBSTRING(PartnerCode, 2, 10) AS INT)) AS MaxNo
     FROM dbo.m_partner
     WHERE PartnerCode LIKE @Like AND LEN(PartnerCode) = 5;`,
    { Like: `${prefix}[0-9][0-9][0-9][0-9]` });

  const next = (max === null || max === undefined) ? 1 : Number(max) + 1;
  return `${prefix}${String(next).padStart(4, '0')}`;
}

export async function savePartner(p) {
  if (!p.partnerName) throw new BusinessError('名称は必須です。');

  const values = {
    Code: p.partnerCode || await nextPartnerCode(p.partnerType || 'CUSTOMER'),
    Name: p.partnerName,
    Kana: p.partnerKana ?? null,
    Type: p.partnerType || 'CUSTOMER',
    Individual: !!p.isIndividual,
    Zip: p.postalCode ?? null,
    Addr: p.address ?? null,
    Tel: p.tel ?? null,
    Mail: p.email ?? null,
    Contact: p.contactName ?? null,
    Reg: p.invoiceRegNo ?? null,
    Closing: p.closingDay ?? 31,
    Months: p.paymentMonths ?? 1,
    PayDay: p.paymentDay ?? 31,
    Bank: p.bankName ?? null,
    Branch: p.branchName ?? null,
    AcNo: p.accountNumber ?? null,
    Holder: p.accountHolder ?? null,
    Remarks: p.remarks ?? null,
    Active: p.isActive !== false,
  };

  if (!p.partnerId) {
    return db.transaction(async (tx) => {
      const id = await tx.scalar(
        `INSERT INTO dbo.m_partner
           (PartnerCode, PartnerName, PartnerKana, PartnerType, IsIndividual, PostalCode, Address,
            Tel, Email, ContactName, InvoiceRegNo, ClosingDay, PaymentMonths, PaymentDay,
            BankName, BranchName, AccountNumber, AccountHolder, Remarks, IsActive)
         VALUES (@Code, @Name, @Kana, @Type, @Individual, @Zip, @Addr,
                 @Tel, @Mail, @Contact, @Reg, @Closing, @Months, @PayDay,
                 @Bank, @Branch, @AcNo, @Holder, @Remarks, @Active);
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
        values);
      return int(id);
    });
  }

  await db.execute(
    `UPDATE dbo.m_partner
     SET PartnerCode = @Code, PartnerName = @Name, PartnerKana = @Kana, PartnerType = @Type,
         IsIndividual = @Individual, PostalCode = @Zip, Address = @Addr, Tel = @Tel, Email = @Mail,
         ContactName = @Contact, InvoiceRegNo = @Reg, ClosingDay = @Closing,
         PaymentMonths = @Months, PaymentDay = @PayDay, BankName = @Bank, BranchName = @Branch,
         AccountNumber = @AcNo, AccountHolder = @Holder, Remarks = @Remarks, IsActive = @Active
     WHERE PartnerId = @Id;`,
    { ...values, Id: p.partnerId });
  return p.partnerId;
}

/*================ 勘定科目・税区分 ================*/

export async function accounts(activeOnly = true) {
  const rows = await db.query(
    `SELECT * FROM dbo.m_account ${activeOnly ? 'WHERE IsActive = 1' : ''} ORDER BY AccountCode;`);
  return rows.map((r) => ({
    accountId: int(r.AccountId),
    accountCode: text(r.AccountCode),
    accountName: text(r.AccountName),
    accountType: text(r.AccountType),
    debitCredit: text(r.DebitCredit),
    isActive: bool(r.IsActive),
  }));
}

/** 勘定科目をコードで引く。仕訳の自動起票で使う。 */
export async function accountIdByCode(code) {
  const id = await db.scalar('SELECT AccountId FROM dbo.m_account WHERE AccountCode = @Code;', { Code: code });
  if (id === null || id === undefined) {
    throw new BusinessError(`勘定科目 ${code} がマスタにありません。`);
  }
  return int(id);
}

export async function taxClasses() {
  const rows = await db.query('SELECT * FROM dbo.m_tax_class ORDER BY TaxClassCode;');
  return rows.map((r) => ({
    taxClassId: int(r.TaxClassId),
    taxClassCode: text(r.TaxClassCode),
    taxClassName: text(r.TaxClassName),
    taxRate: num(r.TaxRate),
    isReduced: bool(r.IsReduced),
    isNonTaxable: bool(r.IsNonTaxable),
  }));
}

/** 税区分をコードで引く。 */
export async function taxClassByCode(code) {
  const list = await taxClasses();
  const found = list.find((t) => t.taxClassCode === code);
  if (!found) throw new BusinessError(`税区分 ${code} がマスタにありません。`);
  return found;
}

/*================ 商品 ================*/

function shapeItem(r) {
  return {
    itemId: int(r.ItemId),
    itemCode: text(r.ItemCode),
    itemName: text(r.ItemName),
    itemCategory: text(r.ItemCategory),
    segmentCode: str(r.SegmentCode),
    unitName: str(r.UnitName),
    unitPrice: num(r.UnitPrice),
    taxClassId: intOrNull(r.TaxClassId),
    accountId: intOrNull(r.AccountId),
    isActive: bool(r.IsActive),
  };
}

export async function items({ category = null, segmentCode = null, activeOnly = true } = {}) {
  const rows = await db.query(
    `SELECT * FROM dbo.m_item
     WHERE (@Cat IS NULL OR ItemCategory = @Cat)
       AND (@Seg IS NULL OR SegmentCode = @Seg)
       AND (@Active = 0 OR IsActive = 1)
     ORDER BY ItemCode;`,
    { Cat: category, Seg: segmentCode, Active: activeOnly ? 1 : 0 });
  return rows.map(shapeItem);
}

/** 商品をコードで引く。請求の自動起票で使う。無ければ null。 */
export async function itemByCode(code) {
  const r = await db.first('SELECT * FROM dbo.m_item WHERE ItemCode = @Code;', { Code: code });
  return r ? shapeItem(r) : null;
}

export async function saveItem(item) {
  if (!item.itemCode || !item.itemName) throw new BusinessError('コードと名称は必須です。');

  const values = {
    Code: item.itemCode, Name: item.itemName, Cat: item.itemCategory || 'OTHER',
    Seg: item.segmentCode ?? null, Unit: item.unitName ?? null, Price: item.unitPrice ?? 0,
    Tax: item.taxClassId ?? null, Account: item.accountId ?? null, Active: item.isActive !== false,
  };

  if (!item.itemId) {
    return db.transaction(async (tx) => {
      const id = await tx.scalar(
        `INSERT INTO dbo.m_item
           (ItemCode, ItemName, ItemCategory, SegmentCode, UnitName, UnitPrice, TaxClassId, AccountId, IsActive)
         VALUES (@Code, @Name, @Cat, @Seg, @Unit, @Price, @Tax, @Account, @Active);
         SELECT CAST(SCOPE_IDENTITY() AS INT) AS Id;`,
        values);
      return int(id);
    });
  }

  await db.execute(
    `UPDATE dbo.m_item
     SET ItemCode = @Code, ItemName = @Name, ItemCategory = @Cat, SegmentCode = @Seg,
         UnitName = @Unit, UnitPrice = @Price, TaxClassId = @Tax, AccountId = @Account, IsActive = @Active
     WHERE ItemId = @Id;`,
    { ...values, Id: item.itemId });
  return item.itemId;
}

/*================ 保証種別・点検計画・介護サービス ================*/

export async function warrantyTypes() {
  const rows = await db.query('SELECT * FROM dbo.m_warranty_type ORDER BY WarrantyTypeId;');
  return rows.map((r) => ({
    warrantyTypeId: int(r.WarrantyTypeId),
    warrantyCode: text(r.WarrantyCode),
    warrantyName: text(r.WarrantyName),
    warrantyMonths: int(r.WarrantyMonths),
    isStatutory: bool(r.IsStatutory),
    remarks: str(r.Remarks),
    periodDisplay: int(r.WarrantyMonths) % 12 === 0
      ? `${int(r.WarrantyMonths) / 12}年`
      : `${int(r.WarrantyMonths)}か月`,
  }));
}

export async function inspectionPlans(activeOnly = true) {
  const rows = await db.query(
    `SELECT * FROM dbo.m_inspection_plan ${activeOnly ? 'WHERE IsActive = 1' : ''} ORDER BY SortOrder;`);
  return rows.map((r) => ({
    planId: int(r.PlanId),
    planCode: text(r.PlanCode),
    planName: text(r.PlanName),
    elapsedMonths: int(r.ElapsedMonths),
    isFree: bool(r.IsFree),
    standardFee: num(r.StandardFee),
    sortOrder: int(r.SortOrder),
    isActive: bool(r.IsActive),
  }));
}

export async function careServices(activeOnly = true) {
  const rows = await db.query(
    `SELECT * FROM dbo.m_care_service ${activeOnly ? 'WHERE IsActive = 1' : ''} ORDER BY ServiceCode;`);
  return rows.map((r) => ({
    careServiceId: int(r.CareServiceId),
    serviceCode: text(r.ServiceCode),
    serviceName: text(r.ServiceName),
    serviceType: text(r.ServiceType),
    unitPoint: int(r.UnitPoint),
    unitPrice: num(r.UnitPrice),
    unitName: str(r.UnitName),
    isActive: bool(r.IsActive),
  }));
}

/**
 * 介護サービスの自己負担額。
 * 介護保険のサービスは「単位数 × 単価 10 円 × 自己負担割合」、自費サービスは単価そのもの。
 */
export function calcCopay(service, copayRate) {
  return service.serviceType === 'INSURED'
    ? Math.round(service.unitPoint * 10 * Number(copayRate ?? 0))
    : service.unitPrice;
}
