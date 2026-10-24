/**********************************************************************
 * 住宅総合販売企業 基幹システム
 * 01_schema.sql : データベースおよびテーブル定義
 *
 * 対象 : Microsoft SQL Server 2019 以降 (Express Edition 可)
 * 文字 : NVARCHAR (Unicode) / 照合順序は Japanese_CI_AS
 * 金額 : DECIMAL(18,2) 円単位
 *
 * 事業区分 (m_segment)
 *   01 戸建住宅販売    02 大型モール開発  03 賃貸
 *   04 高齢者施設管理  05 アフター定期メンテナンス
 **********************************************************************/

SET NOCOUNT ON;

/* フィルター付き索引 (WHERE 付き UNIQUE INDEX) を作るために必要。
   アプリ接続は既定で ON だが、明示しておかないと経路によっては OFF で入る。 */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

/*--------------------------------------------------------------------
 * データベース
 *------------------------------------------------------------------*/
IF DB_ID(N'HousingErpDb') IS NULL
BEGIN
    CREATE DATABASE [HousingErpDb] COLLATE Japanese_CI_AS;
END
GO

/* SQL Server Express は新しい DB を AUTO_CLOSE ON で作る。使っていない間に DB が閉じ、
   アプリを起動するたびに開き直して数秒遅れるので OFF にする（既にある DB にも効く） */
IF EXISTS (SELECT 1 FROM sys.databases WHERE name = N'HousingErpDb' AND is_auto_close_on = 1)
    ALTER DATABASE [HousingErpDb] SET AUTO_CLOSE OFF;
GO

ALTER DATABASE [HousingErpDb] SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;
GO

USE [HousingErpDb];
GO

/*--------------------------------------------------------------------
 * 既存オブジェクトの削除 (再作成用)
 *
 * 相互参照があるため、先に外部キーをすべて外してからテーブルを落とす。
 *------------------------------------------------------------------*/
DECLARE @dropFk NVARCHAR(MAX) = N'';
SELECT @dropFk = @dropFk
     + N'ALTER TABLE ' + QUOTENAME(SCHEMA_NAME(t.schema_id)) + N'.' + QUOTENAME(t.name)
     + N' DROP CONSTRAINT ' + QUOTENAME(f.name) + N';' + CHAR(13) + CHAR(10)
FROM sys.foreign_keys f
INNER JOIN sys.tables t ON t.object_id = f.parent_object_id
WHERE t.name LIKE N'm[_]%' OR t.name LIKE N't[_]%';

IF LEN(@dropFk) > 0 EXEC sp_executesql @dropFk;
GO

DECLARE @dropView NVARCHAR(MAX) = N'';
SELECT @dropView = @dropView
     + N'DROP VIEW ' + QUOTENAME(SCHEMA_NAME(v.schema_id)) + N'.' + QUOTENAME(v.name) + N';' + CHAR(13) + CHAR(10)
FROM sys.views v
WHERE v.name LIKE N'v[_]%';

IF LEN(@dropView) > 0 EXEC sp_executesql @dropView;
GO

DECLARE @dropTable NVARCHAR(MAX) = N'';
SELECT @dropTable = @dropTable
     + N'DROP TABLE ' + QUOTENAME(SCHEMA_NAME(t.schema_id)) + N'.' + QUOTENAME(t.name) + N';' + CHAR(13) + CHAR(10)
FROM sys.tables t
WHERE t.name LIKE N'm[_]%' OR t.name LIKE N't[_]%';

IF LEN(@dropTable) > 0 EXEC sp_executesql @dropTable;
GO

/*====================================================================
 * 1. 共通基盤
 *==================================================================*/

/* 自社情報。1 行だけ持つ。 */
CREATE TABLE dbo.m_system_config (
    ConfigId        INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    CompanyName     NVARCHAR(100)   NOT NULL,
    CompanyKana     NVARCHAR(100)   NULL,
    PostalCode      NVARCHAR(8)     NULL,
    Address         NVARCHAR(200)   NULL,
    Tel             NVARCHAR(20)    NULL,
    InvoiceRegNo    NVARCHAR(20)    NULL,   -- 適格請求書発行事業者登録番号
    FiscalStartMonth TINYINT        NOT NULL CONSTRAINT DF_config_fsm DEFAULT(4),
    UpdatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_config_upd DEFAULT(SYSDATETIME())
);
GO

/* 事業セグメント。本システムの 5 事業。 */
CREATE TABLE dbo.m_segment (
    SegmentCode     NVARCHAR(2)     NOT NULL PRIMARY KEY,
    SegmentName     NVARCHAR(40)    NOT NULL,
    ShortName       NVARCHAR(20)    NOT NULL,
    SortOrder       INT             NOT NULL CONSTRAINT DF_segment_sort DEFAULT(0),
    IsActive        BIT             NOT NULL CONSTRAINT DF_segment_act DEFAULT(1)
);
GO

CREATE TABLE dbo.m_department (
    DepartmentId    INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    DepartmentCode  NVARCHAR(10)    NOT NULL,
    DepartmentName  NVARCHAR(60)    NOT NULL,
    SegmentCode     NVARCHAR(2)     NULL,   -- 主担当セグメント。管理部門は NULL
    ParentId        INT             NULL,
    SortOrder       INT             NOT NULL CONSTRAINT DF_dept_sort DEFAULT(0),
    IsActive        BIT             NOT NULL CONSTRAINT DF_dept_act DEFAULT(1),
    CONSTRAINT UQ_dept_code UNIQUE (DepartmentCode),
    CONSTRAINT FK_dept_segment FOREIGN KEY (SegmentCode) REFERENCES dbo.m_segment(SegmentCode),
    CONSTRAINT FK_dept_parent  FOREIGN KEY (ParentId)    REFERENCES dbo.m_department(DepartmentId)
);
GO

/* 利用者。RoleCode は ADMIN / MANAGER / STAFF / VIEWER。 */
CREATE TABLE dbo.m_user (
    UserId          INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    LoginId         NVARCHAR(30)    NOT NULL,
    UserName        NVARCHAR(60)    NOT NULL,
    UserKana        NVARCHAR(60)    NULL,
    PasswordHash    NVARCHAR(200)   NOT NULL,
    DepartmentId    INT             NULL,
    RoleCode        NVARCHAR(10)    NOT NULL CONSTRAINT DF_user_role DEFAULT(N'STAFF'),
    Email           NVARCHAR(120)   NULL,
    ApprovalLimit   DECIMAL(18,2)   NOT NULL CONSTRAINT DF_user_limit DEFAULT(0),  -- 決裁限度額
    IsActive        BIT             NOT NULL CONSTRAINT DF_user_act DEFAULT(1),
    LastLoginAt     DATETIME2(0)    NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_user_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_user_login UNIQUE (LoginId),
    CONSTRAINT FK_user_dept FOREIGN KEY (DepartmentId) REFERENCES dbo.m_department(DepartmentId)
);
GO

/* 画面・機能の一覧。ロールごとの可否を m_role_feature で持つ。 */
CREATE TABLE dbo.m_feature (
    FeatureCode     NVARCHAR(40)    NOT NULL PRIMARY KEY,
    FeatureName     NVARCHAR(60)    NOT NULL,
    SegmentCode     NVARCHAR(2)     NULL,
    SortOrder       INT             NOT NULL CONSTRAINT DF_feature_sort DEFAULT(0),
    CONSTRAINT FK_feature_segment FOREIGN KEY (SegmentCode) REFERENCES dbo.m_segment(SegmentCode)
);
GO

CREATE TABLE dbo.m_role_feature (
    RoleCode        NVARCHAR(10)    NOT NULL,
    FeatureCode     NVARCHAR(40)    NOT NULL,
    CanView         BIT             NOT NULL CONSTRAINT DF_rf_view DEFAULT(1),
    CanEdit         BIT             NOT NULL CONSTRAINT DF_rf_edit DEFAULT(0),
    CONSTRAINT PK_role_feature PRIMARY KEY (RoleCode, FeatureCode),
    CONSTRAINT FK_rf_feature FOREIGN KEY (FeatureCode) REFERENCES dbo.m_feature(FeatureCode)
);
GO

/* 取引先。顧客・入居者・仕入先・協力業者・テナント・金融機関をまとめて持つ。
   PartnerType : CUSTOMER / SUPPLIER / SUBCON / TENANT / BANK / OWNER */
CREATE TABLE dbo.m_partner (
    PartnerId       INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    PartnerCode     NVARCHAR(12)    NOT NULL,
    PartnerName     NVARCHAR(100)   NOT NULL,
    PartnerKana     NVARCHAR(100)   NULL,
    PartnerType     NVARCHAR(10)    NOT NULL,
    IsIndividual    BIT             NOT NULL CONSTRAINT DF_partner_ind DEFAULT(0),
    PostalCode      NVARCHAR(8)     NULL,
    Address         NVARCHAR(200)   NULL,
    Tel             NVARCHAR(20)    NULL,
    Email           NVARCHAR(120)   NULL,
    ContactName     NVARCHAR(60)    NULL,
    InvoiceRegNo    NVARCHAR(20)    NULL,
    ClosingDay      TINYINT         NOT NULL CONSTRAINT DF_partner_cd DEFAULT(31),  -- 締日 (31=月末)
    PaymentMonths   TINYINT         NOT NULL CONSTRAINT DF_partner_pm DEFAULT(1),   -- 支払月数
    PaymentDay      TINYINT         NOT NULL CONSTRAINT DF_partner_pd DEFAULT(31),
    BankName        NVARCHAR(60)    NULL,
    BranchName      NVARCHAR(60)    NULL,
    AccountNumber   NVARCHAR(20)    NULL,
    AccountHolder   NVARCHAR(100)   NULL,
    Remarks         NVARCHAR(400)   NULL,
    IsActive        BIT             NOT NULL CONSTRAINT DF_partner_act DEFAULT(1),
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_partner_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_partner_code UNIQUE (PartnerCode)
);
GO
CREATE INDEX IX_partner_type ON dbo.m_partner(PartnerType, IsActive);
GO

CREATE TABLE dbo.m_account (
    AccountId       INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    AccountCode     NVARCHAR(8)     NOT NULL,
    AccountName     NVARCHAR(60)    NOT NULL,
    AccountType     NVARCHAR(10)    NOT NULL,  -- ASSET/LIABILITY/EQUITY/REVENUE/EXPENSE
    DebitCredit     NVARCHAR(2)     NOT NULL,  -- D/C (残高が立つ側)
    IsActive        BIT             NOT NULL CONSTRAINT DF_account_act DEFAULT(1),
    CONSTRAINT UQ_account_code UNIQUE (AccountCode)
);
GO

CREATE TABLE dbo.m_tax_class (
    TaxClassId      INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    TaxClassCode    NVARCHAR(8)     NOT NULL,
    TaxClassName    NVARCHAR(40)    NOT NULL,
    TaxRate         DECIMAL(5,3)    NOT NULL,   -- 0.100 / 0.080 / 0.000
    IsReduced       BIT             NOT NULL CONSTRAINT DF_tax_red DEFAULT(0),
    IsNonTaxable    BIT             NOT NULL CONSTRAINT DF_tax_non DEFAULT(0), -- 住宅家賃など非課税
    CONSTRAINT UQ_tax_code UNIQUE (TaxClassCode)
);
GO

/* 商品・仕様・サービス。住宅商品 (プラン)、オプション、賃料科目、介護サービスなど。 */
CREATE TABLE dbo.m_item (
    ItemId          INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    ItemCode        NVARCHAR(16)    NOT NULL,
    ItemName        NVARCHAR(100)   NOT NULL,
    ItemCategory    NVARCHAR(20)    NOT NULL,  -- HOUSE/OPTION/LAND/RENT/FEE/CARE/REPAIR/OTHER
    SegmentCode     NVARCHAR(2)     NULL,
    UnitName        NVARCHAR(10)    NULL,
    UnitPrice       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_item_price DEFAULT(0),
    TaxClassId      INT             NULL,
    AccountId       INT             NULL,      -- 売上計上科目
    IsActive        BIT             NOT NULL CONSTRAINT DF_item_act DEFAULT(1),
    CONSTRAINT UQ_item_code UNIQUE (ItemCode),
    CONSTRAINT FK_item_segment FOREIGN KEY (SegmentCode) REFERENCES dbo.m_segment(SegmentCode),
    CONSTRAINT FK_item_tax     FOREIGN KEY (TaxClassId)  REFERENCES dbo.m_tax_class(TaxClassId),
    CONSTRAINT FK_item_account FOREIGN KEY (AccountId)   REFERENCES dbo.m_account(AccountId)
);
GO

/* 承認ルート。対象種別と金額帯でどの役職まで回すかを決める。 */
CREATE TABLE dbo.m_approval_rule (
    RuleId          INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    TargetType      NVARCHAR(20)    NOT NULL,  -- CONTRACT/PURCHASE/BUDGET/REPAIR/LEASE/CARE/DEVELOP
    SegmentCode     NVARCHAR(2)     NULL,
    AmountFrom      DECIMAL(18,2)   NOT NULL CONSTRAINT DF_rule_from DEFAULT(0),
    AmountTo        DECIMAL(18,2)   NULL,
    StepNo          INT             NOT NULL,
    ApproverRole    NVARCHAR(10)    NOT NULL,  -- MANAGER / ADMIN
    ApproverUserId  INT             NULL,      -- 個人指定する場合
    StepName        NVARCHAR(40)    NOT NULL,
    CONSTRAINT FK_rule_segment FOREIGN KEY (SegmentCode)    REFERENCES dbo.m_segment(SegmentCode),
    CONSTRAINT FK_rule_user    FOREIGN KEY (ApproverUserId) REFERENCES dbo.m_user(UserId)
);
GO

/* 伝票番号の採番。Prefix + 年度 + 連番。 */
CREATE TABLE dbo.t_number_sequence (
    SequenceKey     NVARCHAR(40)    NOT NULL PRIMARY KEY,
    LastNumber      INT             NOT NULL CONSTRAINT DF_seq_last DEFAULT(0),
    UpdatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_seq_upd DEFAULT(SYSDATETIME())
);
GO

/* 汎用承認タスク。TargetType + TargetId で各業務伝票を指す。 */
CREATE TABLE dbo.t_approval_task (
    TaskId          INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    TargetType      NVARCHAR(20)    NOT NULL,
    TargetId        INT             NOT NULL,
    TargetNo        NVARCHAR(30)    NOT NULL,
    Title           NVARCHAR(200)   NOT NULL,
    Amount          DECIMAL(18,2)   NOT NULL CONSTRAINT DF_task_amt DEFAULT(0),
    SegmentCode     NVARCHAR(2)     NULL,
    StepNo          INT             NOT NULL,
    StepName        NVARCHAR(40)    NOT NULL,
    ApproverUserId  INT             NULL,
    ApproverRole    NVARCHAR(10)    NULL,
    Status          NVARCHAR(10)    NOT NULL CONSTRAINT DF_task_st DEFAULT(N'PENDING'), -- PENDING/APPROVED/REJECTED/CANCELED
    RequestedBy     INT             NOT NULL,
    RequestedAt     DATETIME2(0)    NOT NULL CONSTRAINT DF_task_req DEFAULT(SYSDATETIME()),
    DecidedBy       INT             NULL,
    DecidedAt       DATETIME2(0)    NULL,
    Comment         NVARCHAR(400)   NULL,
    CONSTRAINT FK_task_segment FOREIGN KEY (SegmentCode)    REFERENCES dbo.m_segment(SegmentCode),
    CONSTRAINT FK_task_req     FOREIGN KEY (RequestedBy)    REFERENCES dbo.m_user(UserId),
    CONSTRAINT FK_task_apv     FOREIGN KEY (ApproverUserId) REFERENCES dbo.m_user(UserId),
    CONSTRAINT FK_task_dec     FOREIGN KEY (DecidedBy)      REFERENCES dbo.m_user(UserId)
);
GO
CREATE INDEX IX_task_target ON dbo.t_approval_task(TargetType, TargetId);
CREATE INDEX IX_task_status ON dbo.t_approval_task(Status, ApproverUserId);
GO

CREATE TABLE dbo.t_approval_history (
    HistoryId       INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    TargetType      NVARCHAR(20)    NOT NULL,
    TargetId        INT             NOT NULL,
    StepNo          INT             NOT NULL,
    Action          NVARCHAR(10)    NOT NULL,  -- REQUEST/APPROVE/REJECT/CANCEL
    ActedBy         INT             NOT NULL,
    ActedAt         DATETIME2(0)    NOT NULL CONSTRAINT DF_hist_at DEFAULT(SYSDATETIME()),
    Comment         NVARCHAR(400)   NULL,
    CONSTRAINT FK_hist_user FOREIGN KEY (ActedBy) REFERENCES dbo.m_user(UserId)
);
GO
CREATE INDEX IX_hist_target ON dbo.t_approval_history(TargetType, TargetId);
GO

CREATE TABLE dbo.t_audit_log (
    LogId           BIGINT          NOT NULL IDENTITY(1,1) PRIMARY KEY,
    LoggedAt        DATETIME2(0)    NOT NULL CONSTRAINT DF_audit_at DEFAULT(SYSDATETIME()),
    UserId          INT             NULL,
    LoginId         NVARCHAR(30)    NULL,
    FeatureCode     NVARCHAR(40)    NULL,
    Action          NVARCHAR(20)    NOT NULL,
    TargetType      NVARCHAR(20)    NULL,
    TargetId        INT             NULL,
    Detail          NVARCHAR(1000)  NULL
);
GO
CREATE INDEX IX_audit_at ON dbo.t_audit_log(LoggedAt DESC);
GO

/*--------------------------------------------------------------------
 * 会計 (仕訳・請求・入金・支払)
 *------------------------------------------------------------------*/
CREATE TABLE dbo.t_journal (
    JournalId       INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    JournalNo       NVARCHAR(20)    NOT NULL,
    JournalDate     DATE            NOT NULL,
    SegmentCode     NVARCHAR(2)     NULL,
    SourceType      NVARCHAR(20)    NULL,   -- INVOICE/RECEIPT/PAYMENT/COST/CONTRACT/MANUAL
    SourceId        INT             NULL,
    Summary         NVARCHAR(200)   NOT NULL,
    TotalAmount     DECIMAL(18,2)   NOT NULL CONSTRAINT DF_jnl_amt DEFAULT(0),
    Status          NVARCHAR(10)    NOT NULL CONSTRAINT DF_jnl_st DEFAULT(N'FIXED'), -- FIXED/CANCELED
    CreatedBy       INT             NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_jnl_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_jnl_no UNIQUE (JournalNo),
    CONSTRAINT FK_jnl_segment FOREIGN KEY (SegmentCode) REFERENCES dbo.m_segment(SegmentCode),
    CONSTRAINT FK_jnl_user    FOREIGN KEY (CreatedBy)   REFERENCES dbo.m_user(UserId)
);
GO
CREATE INDEX IX_jnl_date ON dbo.t_journal(JournalDate);
GO

CREATE TABLE dbo.t_journal_line (
    LineId          INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    JournalId       INT             NOT NULL,
    LineNumber          INT             NOT NULL,
    DebitCredit     NVARCHAR(2)     NOT NULL,  -- D/C
    AccountId       INT             NOT NULL,
    Amount          DECIMAL(18,2)   NOT NULL,
    TaxClassId      INT             NULL,
    TaxAmount       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_jnll_tax DEFAULT(0),
    PartnerId       INT             NULL,
    DepartmentId    INT             NULL,
    Note            NVARCHAR(200)   NULL,
    CONSTRAINT FK_jnll_jnl     FOREIGN KEY (JournalId)    REFERENCES dbo.t_journal(JournalId) ON DELETE CASCADE,
    CONSTRAINT FK_jnll_account FOREIGN KEY (AccountId)    REFERENCES dbo.m_account(AccountId),
    CONSTRAINT FK_jnll_tax     FOREIGN KEY (TaxClassId)   REFERENCES dbo.m_tax_class(TaxClassId),
    CONSTRAINT FK_jnll_partner FOREIGN KEY (PartnerId)    REFERENCES dbo.m_partner(PartnerId),
    CONSTRAINT FK_jnll_dept    FOREIGN KEY (DepartmentId) REFERENCES dbo.m_department(DepartmentId)
);
GO
CREATE INDEX IX_jnll_jnl ON dbo.t_journal_line(JournalId);
GO

/* 請求。5 事業すべての売上請求をここに集約する。
   SourceType : CONTRACT (戸建契約) / TENANT (テナント) / LEASE (賃貸)
                CARE (施設) / REPAIR (補修) / OTHER */
CREATE TABLE dbo.t_invoice (
    InvoiceId       INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    InvoiceNo       NVARCHAR(20)    NOT NULL,
    InvoiceDate     DATE            NOT NULL,
    SegmentCode     NVARCHAR(2)     NOT NULL,
    SourceType      NVARCHAR(20)    NOT NULL,
    SourceId        INT             NULL,
    PartnerId       INT             NOT NULL,
    BillingYm       NVARCHAR(6)     NULL,      -- 対象年月 (月次請求用) YYYYMM
    Subject         NVARCHAR(200)   NOT NULL,
    SubTotal        DECIMAL(18,2)   NOT NULL CONSTRAINT DF_inv_sub DEFAULT(0),
    TaxAmount       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_inv_tax DEFAULT(0),
    TotalAmount     DECIMAL(18,2)   NOT NULL CONSTRAINT DF_inv_tot DEFAULT(0),
    ReceivedAmount  DECIMAL(18,2)   NOT NULL CONSTRAINT DF_inv_rec DEFAULT(0),
    DueDate         DATE            NULL,
    Status          NVARCHAR(10)    NOT NULL CONSTRAINT DF_inv_st DEFAULT(N'OPEN'), -- OPEN/PARTIAL/PAID/CANCELED
    JournalId       INT             NULL,
    Remarks         NVARCHAR(400)   NULL,
    CreatedBy       INT             NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_inv_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_inv_no UNIQUE (InvoiceNo),
    CONSTRAINT FK_inv_segment FOREIGN KEY (SegmentCode) REFERENCES dbo.m_segment(SegmentCode),
    CONSTRAINT FK_inv_partner FOREIGN KEY (PartnerId)   REFERENCES dbo.m_partner(PartnerId),
    CONSTRAINT FK_inv_jnl     FOREIGN KEY (JournalId)   REFERENCES dbo.t_journal(JournalId),
    CONSTRAINT FK_inv_user    FOREIGN KEY (CreatedBy)   REFERENCES dbo.m_user(UserId)
);
GO
CREATE INDEX IX_inv_partner ON dbo.t_invoice(PartnerId, Status);
CREATE INDEX IX_inv_source  ON dbo.t_invoice(SourceType, SourceId);
CREATE INDEX IX_inv_ym      ON dbo.t_invoice(BillingYm, SegmentCode);
GO

CREATE TABLE dbo.t_invoice_line (
    LineId          INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    InvoiceId       INT             NOT NULL,
    LineNumber          INT             NOT NULL,
    ItemId          INT             NULL,
    ItemName        NVARCHAR(100)   NOT NULL,
    Quantity        DECIMAL(18,3)   NOT NULL CONSTRAINT DF_invl_qty DEFAULT(1),
    UnitName        NVARCHAR(10)    NULL,
    UnitPrice       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_invl_up DEFAULT(0),
    Amount          DECIMAL(18,2)   NOT NULL CONSTRAINT DF_invl_amt DEFAULT(0),
    TaxClassId      INT             NULL,
    TaxAmount       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_invl_tax DEFAULT(0),
    AccountId       INT             NULL,
    Note            NVARCHAR(200)   NULL,
    CONSTRAINT FK_invl_inv     FOREIGN KEY (InvoiceId)  REFERENCES dbo.t_invoice(InvoiceId) ON DELETE CASCADE,
    CONSTRAINT FK_invl_item    FOREIGN KEY (ItemId)     REFERENCES dbo.m_item(ItemId),
    CONSTRAINT FK_invl_tax     FOREIGN KEY (TaxClassId) REFERENCES dbo.m_tax_class(TaxClassId),
    CONSTRAINT FK_invl_account FOREIGN KEY (AccountId)  REFERENCES dbo.m_account(AccountId)
);
GO
CREATE INDEX IX_invl_inv ON dbo.t_invoice_line(InvoiceId);
GO

CREATE TABLE dbo.t_receipt (
    ReceiptId       INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    ReceiptNo       NVARCHAR(20)    NOT NULL,
    ReceiptDate     DATE            NOT NULL,
    PartnerId       INT             NOT NULL,
    PayerName       NVARCHAR(100)   NULL,      -- 振込名義 (自動消込の突合に使う)
    Amount          DECIMAL(18,2)   NOT NULL,
    AppliedAmount   DECIMAL(18,2)   NOT NULL CONSTRAINT DF_rcp_app DEFAULT(0),
    Method          NVARCHAR(10)    NOT NULL CONSTRAINT DF_rcp_m DEFAULT(N'TRANSFER'), -- TRANSFER/CASH/DEBIT/CHECK
    BankName        NVARCHAR(60)    NULL,
    SegmentCode     NVARCHAR(2)     NULL,
    JournalId       INT             NULL,
    Remarks         NVARCHAR(400)   NULL,
    CreatedBy       INT             NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_rcp_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_rcp_no UNIQUE (ReceiptNo),
    CONSTRAINT FK_rcp_partner FOREIGN KEY (PartnerId)   REFERENCES dbo.m_partner(PartnerId),
    CONSTRAINT FK_rcp_segment FOREIGN KEY (SegmentCode) REFERENCES dbo.m_segment(SegmentCode),
    CONSTRAINT FK_rcp_jnl     FOREIGN KEY (JournalId)   REFERENCES dbo.t_journal(JournalId),
    CONSTRAINT FK_rcp_user    FOREIGN KEY (CreatedBy)   REFERENCES dbo.m_user(UserId)
);
GO

CREATE TABLE dbo.t_receipt_detail (
    DetailId        INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    ReceiptId       INT             NOT NULL,
    InvoiceId       INT             NOT NULL,
    AppliedAmount   DECIMAL(18,2)   NOT NULL,
    CONSTRAINT FK_rcpd_rcp FOREIGN KEY (ReceiptId) REFERENCES dbo.t_receipt(ReceiptId) ON DELETE CASCADE,
    CONSTRAINT FK_rcpd_inv FOREIGN KEY (InvoiceId) REFERENCES dbo.t_invoice(InvoiceId)
);
GO
CREATE INDEX IX_rcpd_inv ON dbo.t_receipt_detail(InvoiceId);
GO

/* 支払債務。発注・原価計上から起票する。 */
CREATE TABLE dbo.t_payable (
    PayableId       INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    PayableNo       NVARCHAR(20)    NOT NULL,
    PayableDate     DATE            NOT NULL,
    PartnerId       INT             NOT NULL,
    SegmentCode     NVARCHAR(2)     NULL,
    SourceType      NVARCHAR(20)    NULL,      -- COST/LAND/DEVELOP/REPAIR/OTHER
    SourceId        INT             NULL,
    Subject         NVARCHAR(200)   NOT NULL,
    Amount          DECIMAL(18,2)   NOT NULL,
    TaxAmount       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_pay_tax DEFAULT(0),
    TotalAmount     DECIMAL(18,2)   NOT NULL,
    PaidAmount      DECIMAL(18,2)   NOT NULL CONSTRAINT DF_pay_paid DEFAULT(0),
    DueDate         DATE            NULL,
    Status          NVARCHAR(10)    NOT NULL CONSTRAINT DF_pay_st DEFAULT(N'OPEN'),
    JournalId       INT             NULL,
    CreatedBy       INT             NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_pay_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_pay_no UNIQUE (PayableNo),
    CONSTRAINT FK_pay_partner FOREIGN KEY (PartnerId)   REFERENCES dbo.m_partner(PartnerId),
    CONSTRAINT FK_pay_segment FOREIGN KEY (SegmentCode) REFERENCES dbo.m_segment(SegmentCode),
    CONSTRAINT FK_pay_jnl     FOREIGN KEY (JournalId)   REFERENCES dbo.t_journal(JournalId),
    CONSTRAINT FK_pay_user    FOREIGN KEY (CreatedBy)   REFERENCES dbo.m_user(UserId)
);
GO
CREATE INDEX IX_pay_partner ON dbo.t_payable(PartnerId, Status);
GO

CREATE TABLE dbo.t_payment (
    PaymentId       INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    PaymentNo       NVARCHAR(20)    NOT NULL,
    PaymentDate     DATE            NOT NULL,
    PartnerId       INT             NOT NULL,
    Amount          DECIMAL(18,2)   NOT NULL,
    Method          NVARCHAR(10)    NOT NULL CONSTRAINT DF_pmt_m DEFAULT(N'TRANSFER'),
    JournalId       INT             NULL,
    Remarks         NVARCHAR(400)   NULL,
    CreatedBy       INT             NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_pmt_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_pmt_no UNIQUE (PaymentNo),
    CONSTRAINT FK_pmt_partner FOREIGN KEY (PartnerId) REFERENCES dbo.m_partner(PartnerId),
    CONSTRAINT FK_pmt_jnl     FOREIGN KEY (JournalId) REFERENCES dbo.t_journal(JournalId),
    CONSTRAINT FK_pmt_user    FOREIGN KEY (CreatedBy) REFERENCES dbo.m_user(UserId)
);
GO

CREATE TABLE dbo.t_payment_detail (
    DetailId        INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    PaymentId       INT             NOT NULL,
    PayableId       INT             NOT NULL,
    AppliedAmount   DECIMAL(18,2)   NOT NULL,
    CONSTRAINT FK_pmtd_pmt FOREIGN KEY (PaymentId) REFERENCES dbo.t_payment(PaymentId) ON DELETE CASCADE,
    CONSTRAINT FK_pmtd_pay FOREIGN KEY (PayableId) REFERENCES dbo.t_payable(PayableId)
);
GO

/*====================================================================
 * 2. ① 戸建住宅販売事業
 *==================================================================*/

/* 分譲地 (団地)。注文住宅は分譲地に属さないため NULL 許容で扱う。 */
CREATE TABLE dbo.m_subdivision (
    SubdivisionId   INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    SubdivisionCode NVARCHAR(12)    NOT NULL,
    SubdivisionName NVARCHAR(100)   NOT NULL,
    Prefecture      NVARCHAR(10)    NULL,
    Address         NVARCHAR(200)   NULL,
    TotalLots       INT             NOT NULL CONSTRAINT DF_sub_lots DEFAULT(0),
    SalesStartDate  DATE            NULL,
    Status          NVARCHAR(10)    NOT NULL CONSTRAINT DF_sub_st DEFAULT(N'PLAN'), -- PLAN/SELLING/CLOSED
    DepartmentId    INT             NULL,
    Remarks         NVARCHAR(400)   NULL,
    CONSTRAINT UQ_sub_code UNIQUE (SubdivisionCode),
    CONSTRAINT FK_sub_dept FOREIGN KEY (DepartmentId) REFERENCES dbo.m_department(DepartmentId)
);
GO

/* 用地仕入。取得した土地の原価を持ち、区画へ按分する。 */
CREATE TABLE dbo.t_land_acquisition (
    LandId          INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    LandNo          NVARCHAR(20)    NOT NULL,
    SubdivisionId   INT             NULL,
    LandName        NVARCHAR(100)   NOT NULL,
    Address         NVARCHAR(200)   NULL,
    LandArea        DECIMAL(12,2)   NOT NULL CONSTRAINT DF_land_area DEFAULT(0),  -- m2
    SellerPartnerId INT             NULL,
    ContractDate    DATE            NULL,
    SettlementDate  DATE            NULL,
    LandPrice       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_land_price DEFAULT(0),
    BrokerFee       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_land_broker DEFAULT(0),
    OtherCost       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_land_other DEFAULT(0),
    TotalCost       AS (LandPrice + BrokerFee + OtherCost) PERSISTED,
    Status          NVARCHAR(10)    NOT NULL CONSTRAINT DF_land_st DEFAULT(N'PLAN'), -- PLAN/CONTRACTED/SETTLED
    Remarks         NVARCHAR(400)   NULL,
    CreatedBy       INT             NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_land_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_land_no UNIQUE (LandNo),
    CONSTRAINT FK_land_sub    FOREIGN KEY (SubdivisionId)   REFERENCES dbo.m_subdivision(SubdivisionId),
    CONSTRAINT FK_land_seller FOREIGN KEY (SellerPartnerId) REFERENCES dbo.m_partner(PartnerId),
    CONSTRAINT FK_land_user   FOREIGN KEY (CreatedBy)       REFERENCES dbo.m_user(UserId)
);
GO

/* 住宅物件 (区画)。分譲・注文の両方をここで管理する。 */
CREATE TABLE dbo.t_house_lot (
    LotId           INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    LotNo           NVARCHAR(20)    NOT NULL,
    SubdivisionId   INT             NULL,
    LandId          INT             NULL,
    LotName         NVARCHAR(100)   NOT NULL,
    SaleType        NVARCHAR(10)    NOT NULL CONSTRAINT DF_lot_type DEFAULT(N'BUILT'), -- BUILT(建売)/ORDER(注文)/LANDONLY(土地)
    Address         NVARCHAR(200)   NULL,
    LandArea        DECIMAL(12,2)   NOT NULL CONSTRAINT DF_lot_larea DEFAULT(0),
    BuildingArea    DECIMAL(12,2)   NOT NULL CONSTRAINT DF_lot_barea DEFAULT(0),
    FloorPlan       NVARCHAR(20)    NULL,      -- 4LDK など
    PlanItemId      INT             NULL,      -- 住宅商品 (プラン)
    ListPrice       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_lot_price DEFAULT(0),
    LandCost        DECIMAL(18,2)   NOT NULL CONSTRAINT DF_lot_lcost DEFAULT(0),  -- 按分された土地原価
    BuildingBudget  DECIMAL(18,2)   NOT NULL CONSTRAINT DF_lot_bbudget DEFAULT(0),
    Status          NVARCHAR(12)    NOT NULL CONSTRAINT DF_lot_st DEFAULT(N'PLAN'),
        -- PLAN/SELLING/RESERVED/CONTRACTED/BUILDING/DELIVERED
    SalesUserId     INT             NULL,
    CompletionDate  DATE            NULL,
    Remarks         NVARCHAR(400)   NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_lot_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_lot_no UNIQUE (LotNo),
    CONSTRAINT FK_lot_sub   FOREIGN KEY (SubdivisionId) REFERENCES dbo.m_subdivision(SubdivisionId),
    CONSTRAINT FK_lot_land  FOREIGN KEY (LandId)        REFERENCES dbo.t_land_acquisition(LandId),
    CONSTRAINT FK_lot_plan  FOREIGN KEY (PlanItemId)    REFERENCES dbo.m_item(ItemId),
    CONSTRAINT FK_lot_user  FOREIGN KEY (SalesUserId)   REFERENCES dbo.m_user(UserId)
);
GO
CREATE INDEX IX_lot_status ON dbo.t_house_lot(Status, SubdivisionId);
GO

/* 見込客 (反響)。 */
CREATE TABLE dbo.t_lead (
    LeadId          INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    LeadNo          NVARCHAR(20)    NOT NULL,
    LeadName        NVARCHAR(60)    NOT NULL,
    LeadKana        NVARCHAR(60)    NULL,
    Tel             NVARCHAR(20)    NULL,
    Email           NVARCHAR(120)   NULL,
    Address         NVARCHAR(200)   NULL,
    SourceType      NVARCHAR(20)    NOT NULL CONSTRAINT DF_lead_src DEFAULT(N'WEB'), -- WEB/EVENT/REFERRAL/PORTAL/WALKIN
    InquiryDate     DATE            NOT NULL,
    DesiredArea     NVARCHAR(60)    NULL,
    BudgetAmount    DECIMAL(18,2)   NOT NULL CONSTRAINT DF_lead_bud DEFAULT(0),
    FamilySize      INT             NOT NULL CONSTRAINT DF_lead_fam DEFAULT(0),
    Rank            NVARCHAR(2)     NOT NULL CONSTRAINT DF_lead_rank DEFAULT(N'C'),  -- A/B/C/D
    Status          NVARCHAR(12)    NOT NULL CONSTRAINT DF_lead_st DEFAULT(N'OPEN'), -- OPEN/NEGOTIATE/CONTRACTED/LOST
    SalesUserId     INT             NULL,
    PartnerId       INT             NULL,      -- 契約時に顧客として登録した取引先
    LostReason      NVARCHAR(200)   NULL,
    Remarks         NVARCHAR(400)   NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_lead_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_lead_no UNIQUE (LeadNo),
    CONSTRAINT FK_lead_user    FOREIGN KEY (SalesUserId) REFERENCES dbo.m_user(UserId),
    CONSTRAINT FK_lead_partner FOREIGN KEY (PartnerId)   REFERENCES dbo.m_partner(PartnerId)
);
GO
CREATE INDEX IX_lead_status ON dbo.t_lead(Status, SalesUserId);
GO

/* 来場・商談記録。 */
CREATE TABLE dbo.t_visit_log (
    VisitId         INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    LeadId          INT             NOT NULL,
    VisitDate       DATE            NOT NULL,
    VisitType       NVARCHAR(12)    NOT NULL CONSTRAINT DF_visit_t DEFAULT(N'SHOWROOM'), -- SHOWROOM/SITE/ONLINE/CALL/VISIT
    LotId           INT             NULL,
    StaffUserId     INT             NULL,
    Content         NVARCHAR(1000)  NOT NULL,
    NextAction      NVARCHAR(200)   NULL,
    NextActionDate  DATE            NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_visit_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT FK_visit_lead FOREIGN KEY (LeadId)      REFERENCES dbo.t_lead(LeadId) ON DELETE CASCADE,
    CONSTRAINT FK_visit_lot  FOREIGN KEY (LotId)       REFERENCES dbo.t_house_lot(LotId),
    CONSTRAINT FK_visit_user FOREIGN KEY (StaffUserId) REFERENCES dbo.m_user(UserId)
);
GO
CREATE INDEX IX_visit_lead ON dbo.t_visit_log(LeadId, VisitDate DESC);
GO

/* 売買契約 / 建築請負契約。 */
CREATE TABLE dbo.t_sales_contract (
    ContractId      INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    ContractNo      NVARCHAR(20)    NOT NULL,
    ContractDate    DATE            NOT NULL,
    LotId           INT             NOT NULL,
    LeadId          INT             NULL,
    PartnerId       INT             NOT NULL,          -- 買主
    ContractType    NVARCHAR(10)    NOT NULL CONSTRAINT DF_sc_type DEFAULT(N'SALE'), -- SALE/BUILD
    LandPrice       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_sc_land DEFAULT(0),
    BuildingPrice   DECIMAL(18,2)   NOT NULL CONSTRAINT DF_sc_bldg DEFAULT(0),
    OptionPrice     DECIMAL(18,2)   NOT NULL CONSTRAINT DF_sc_opt DEFAULT(0),
    TaxAmount       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_sc_tax DEFAULT(0),
    TotalAmount     DECIMAL(18,2)   NOT NULL CONSTRAINT DF_sc_tot DEFAULT(0),
    DepositAmount   DECIMAL(18,2)   NOT NULL CONSTRAINT DF_sc_dep DEFAULT(0),   -- 手付金
    LoanAmount      DECIMAL(18,2)   NOT NULL CONSTRAINT DF_sc_loan DEFAULT(0),
    LoanBankId      INT             NULL,
    LoanApproved    BIT             NOT NULL CONSTRAINT DF_sc_loanok DEFAULT(0),
    PlannedHandover DATE            NULL,
    SalesUserId     INT             NULL,
    Status          NVARCHAR(12)    NOT NULL CONSTRAINT DF_sc_st DEFAULT(N'DRAFT'),
        -- DRAFT/PENDING/APPROVED/DELIVERED/CANCELED
    CancelReason    NVARCHAR(200)   NULL,
    Remarks         NVARCHAR(400)   NULL,
    CreatedBy       INT             NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_sc_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_sc_no UNIQUE (ContractNo),
    CONSTRAINT FK_sc_lot     FOREIGN KEY (LotId)       REFERENCES dbo.t_house_lot(LotId),
    CONSTRAINT FK_sc_lead    FOREIGN KEY (LeadId)      REFERENCES dbo.t_lead(LeadId),
    CONSTRAINT FK_sc_partner FOREIGN KEY (PartnerId)   REFERENCES dbo.m_partner(PartnerId),
    CONSTRAINT FK_sc_bank    FOREIGN KEY (LoanBankId)  REFERENCES dbo.m_partner(PartnerId),
    CONSTRAINT FK_sc_user    FOREIGN KEY (SalesUserId) REFERENCES dbo.m_user(UserId),
    CONSTRAINT FK_sc_crtuser FOREIGN KEY (CreatedBy)   REFERENCES dbo.m_user(UserId)
);
GO
CREATE INDEX IX_sc_lot ON dbo.t_sales_contract(LotId);
GO

/* 資金計画 (入金スケジュール)。手付金・中間金・最終金・ローン実行。 */
CREATE TABLE dbo.t_contract_schedule (
    ScheduleId      INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    ContractId      INT             NOT NULL,
    SeqNo           INT             NOT NULL,
    PaymentType     NVARCHAR(12)    NOT NULL,  -- DEPOSIT/INTERIM/FINAL/LOAN/OPTION
    PlannedDate     DATE            NOT NULL,
    PlannedAmount   DECIMAL(18,2)   NOT NULL,
    InvoiceId       INT             NULL,
    ReceivedAmount  DECIMAL(18,2)   NOT NULL CONSTRAINT DF_cs_rec DEFAULT(0),
    ReceivedDate    DATE            NULL,
    Status          NVARCHAR(10)    NOT NULL CONSTRAINT DF_cs_st DEFAULT(N'PLAN'), -- PLAN/BILLED/RECEIVED
    Note            NVARCHAR(200)   NULL,
    CONSTRAINT FK_cs_contract FOREIGN KEY (ContractId) REFERENCES dbo.t_sales_contract(ContractId) ON DELETE CASCADE,
    CONSTRAINT FK_cs_invoice  FOREIGN KEY (InvoiceId)  REFERENCES dbo.t_invoice(InvoiceId)
);
GO

/* 工事。戸建 (①) と 補修 (⑤)、モール (②) の施工を共通で扱う。 */
CREATE TABLE dbo.t_construction (
    ConstructionId  INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    ConstructionNo  NVARCHAR(20)    NOT NULL,
    SegmentCode     NVARCHAR(2)     NOT NULL,
    LotId           INT             NULL,
    DevProjectId    INT             NULL,      -- ② 開発プロジェクト (FK は後で付与)
    ConstructionName NVARCHAR(100)  NOT NULL,
    ContractorId    INT             NULL,      -- 元請・施工業者
    PlannedStart    DATE            NULL,
    PlannedEnd      DATE            NULL,
    ActualStart     DATE            NULL,
    ActualEnd       DATE            NULL,
    BudgetAmount    DECIMAL(18,2)   NOT NULL CONSTRAINT DF_con_bud DEFAULT(0),
    ActualCost      DECIMAL(18,2)   NOT NULL CONSTRAINT DF_con_act DEFAULT(0),
    ProgressRate    DECIMAL(5,2)    NOT NULL CONSTRAINT DF_con_prog DEFAULT(0),
    Status          NVARCHAR(12)    NOT NULL CONSTRAINT DF_con_st DEFAULT(N'PLAN'),
        -- PLAN/STARTED/INSPECTION/COMPLETED
    SiteManagerId   INT             NULL,
    Remarks         NVARCHAR(400)   NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_con_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_con_no UNIQUE (ConstructionNo),
    CONSTRAINT FK_con_segment    FOREIGN KEY (SegmentCode)   REFERENCES dbo.m_segment(SegmentCode),
    CONSTRAINT FK_con_lot        FOREIGN KEY (LotId)         REFERENCES dbo.t_house_lot(LotId),
    CONSTRAINT FK_con_contractor FOREIGN KEY (ContractorId)  REFERENCES dbo.m_partner(PartnerId),
    CONSTRAINT FK_con_manager    FOREIGN KEY (SiteManagerId) REFERENCES dbo.m_user(UserId)
);
GO
CREATE INDEX IX_con_status ON dbo.t_construction(Status, SegmentCode);
GO

/* 工程進捗。基礎・上棟・内装・完了検査など。 */
CREATE TABLE dbo.t_construction_progress (
    ProgressId      INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    ConstructionId  INT             NOT NULL,
    StepNo          INT             NOT NULL,
    StepName        NVARCHAR(40)    NOT NULL,
    PlannedDate     DATE            NULL,
    ActualDate      DATE            NULL,
    ProgressRate    DECIMAL(5,2)    NOT NULL CONSTRAINT DF_prog_rate DEFAULT(0),
    CheckedBy       INT             NULL,
    Note            NVARCHAR(400)   NULL,
    CONSTRAINT FK_prog_con  FOREIGN KEY (ConstructionId) REFERENCES dbo.t_construction(ConstructionId) ON DELETE CASCADE,
    CONSTRAINT FK_prog_user FOREIGN KEY (CheckedBy)      REFERENCES dbo.m_user(UserId)
);
GO

/* 実行予算。工事 or 開発プロジェクト単位。 */
CREATE TABLE dbo.t_budget (
    BudgetId        INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    BudgetNo        NVARCHAR(20)    NOT NULL,
    SegmentCode     NVARCHAR(2)     NOT NULL,
    ConstructionId  INT             NULL,
    DevProjectId    INT             NULL,
    BudgetName      NVARCHAR(100)   NOT NULL,
    TotalAmount     DECIMAL(18,2)   NOT NULL CONSTRAINT DF_bud_tot DEFAULT(0),
    Version         INT             NOT NULL CONSTRAINT DF_bud_ver DEFAULT(1),
    Status          NVARCHAR(10)    NOT NULL CONSTRAINT DF_bud_st DEFAULT(N'DRAFT'), -- DRAFT/PENDING/APPROVED
    CreatedBy       INT             NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_bud_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_bud_no UNIQUE (BudgetNo),
    CONSTRAINT FK_bud_segment FOREIGN KEY (SegmentCode)    REFERENCES dbo.m_segment(SegmentCode),
    CONSTRAINT FK_bud_con     FOREIGN KEY (ConstructionId) REFERENCES dbo.t_construction(ConstructionId),
    CONSTRAINT FK_bud_user    FOREIGN KEY (CreatedBy)      REFERENCES dbo.m_user(UserId)
);
GO

CREATE TABLE dbo.t_budget_line (
    LineId          INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    BudgetId        INT             NOT NULL,
    LineNumber          INT             NOT NULL,
    CostType        NVARCHAR(12)    NOT NULL,  -- LAND/MATERIAL/LABOR/OUTSOURCE/EXPENSE/OTHER
    Description     NVARCHAR(100)   NOT NULL,
    Quantity        DECIMAL(18,3)   NOT NULL CONSTRAINT DF_budl_qty DEFAULT(1),
    UnitName        NVARCHAR(10)    NULL,
    UnitPrice       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_budl_up DEFAULT(0),
    Amount          DECIMAL(18,2)   NOT NULL CONSTRAINT DF_budl_amt DEFAULT(0),
    SupplierId      INT             NULL,
    CONSTRAINT FK_budl_bud      FOREIGN KEY (BudgetId)   REFERENCES dbo.t_budget(BudgetId) ON DELETE CASCADE,
    CONSTRAINT FK_budl_supplier FOREIGN KEY (SupplierId) REFERENCES dbo.m_partner(PartnerId)
);
GO

/* 発注。 */
CREATE TABLE dbo.t_purchase_order (
    OrderId         INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    OrderNo         NVARCHAR(20)    NOT NULL,
    OrderDate       DATE            NOT NULL,
    SegmentCode     NVARCHAR(2)     NOT NULL,
    ConstructionId  INT             NULL,
    DevProjectId    INT             NULL,
    RepairOrderId   INT             NULL,
    SupplierId      INT             NOT NULL,
    Subject         NVARCHAR(200)   NOT NULL,
    Amount          DECIMAL(18,2)   NOT NULL CONSTRAINT DF_po_amt DEFAULT(0),
    TaxAmount       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_po_tax DEFAULT(0),
    TotalAmount     DECIMAL(18,2)   NOT NULL CONSTRAINT DF_po_tot DEFAULT(0),
    DeliveryDate    DATE            NULL,
    Status          NVARCHAR(12)    NOT NULL CONSTRAINT DF_po_st DEFAULT(N'DRAFT'),
        -- DRAFT/PENDING/APPROVED/DELIVERED/CLOSED/CANCELED
    CreatedBy       INT             NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_po_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_po_no UNIQUE (OrderNo),
    CONSTRAINT FK_po_segment  FOREIGN KEY (SegmentCode)    REFERENCES dbo.m_segment(SegmentCode),
    CONSTRAINT FK_po_con      FOREIGN KEY (ConstructionId) REFERENCES dbo.t_construction(ConstructionId),
    CONSTRAINT FK_po_supplier FOREIGN KEY (SupplierId)     REFERENCES dbo.m_partner(PartnerId),
    CONSTRAINT FK_po_user     FOREIGN KEY (CreatedBy)      REFERENCES dbo.m_user(UserId)
);
GO
CREATE INDEX IX_po_status ON dbo.t_purchase_order(Status, SupplierId);
GO

CREATE TABLE dbo.t_purchase_order_line (
    LineId          INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    OrderId         INT             NOT NULL,
    LineNumber          INT             NOT NULL,
    CostType        NVARCHAR(12)    NOT NULL,
    Description     NVARCHAR(100)   NOT NULL,
    Quantity        DECIMAL(18,3)   NOT NULL CONSTRAINT DF_pol_qty DEFAULT(1),
    UnitName        NVARCHAR(10)    NULL,
    UnitPrice       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_pol_up DEFAULT(0),
    Amount          DECIMAL(18,2)   NOT NULL CONSTRAINT DF_pol_amt DEFAULT(0),
    CONSTRAINT FK_pol_po FOREIGN KEY (OrderId) REFERENCES dbo.t_purchase_order(OrderId) ON DELETE CASCADE
);
GO

/* 原価実績。出来高・請求受領で計上する。 */
CREATE TABLE dbo.t_cost_actual (
    CostId          INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    CostNo          NVARCHAR(20)    NOT NULL,
    CostDate        DATE            NOT NULL,
    SegmentCode     NVARCHAR(2)     NOT NULL,
    ConstructionId  INT             NULL,
    DevProjectId    INT             NULL,
    LotId           INT             NULL,
    OrderId         INT             NULL,
    RepairOrderId   INT             NULL,
    CostType        NVARCHAR(12)    NOT NULL,
    SupplierId      INT             NULL,
    Description     NVARCHAR(200)   NOT NULL,
    Amount          DECIMAL(18,2)   NOT NULL,
    TaxAmount       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_cost_tax DEFAULT(0),
    PayableId       INT             NULL,
    CreatedBy       INT             NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_cost_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_cost_no UNIQUE (CostNo),
    CONSTRAINT FK_cost_segment  FOREIGN KEY (SegmentCode)    REFERENCES dbo.m_segment(SegmentCode),
    CONSTRAINT FK_cost_con      FOREIGN KEY (ConstructionId) REFERENCES dbo.t_construction(ConstructionId),
    CONSTRAINT FK_cost_lot      FOREIGN KEY (LotId)          REFERENCES dbo.t_house_lot(LotId),
    CONSTRAINT FK_cost_po       FOREIGN KEY (OrderId)        REFERENCES dbo.t_purchase_order(OrderId),
    CONSTRAINT FK_cost_supplier FOREIGN KEY (SupplierId)     REFERENCES dbo.m_partner(PartnerId),
    CONSTRAINT FK_cost_payable  FOREIGN KEY (PayableId)      REFERENCES dbo.t_payable(PayableId),
    CONSTRAINT FK_cost_user     FOREIGN KEY (CreatedBy)      REFERENCES dbo.m_user(UserId)
);
GO
CREATE INDEX IX_cost_lot ON dbo.t_cost_actual(LotId);
CREATE INDEX IX_cost_con ON dbo.t_cost_actual(ConstructionId);
GO

/* 引渡し。⑤ アフターメンテナンスの起点になる。 */
CREATE TABLE dbo.t_handover (
    HandoverId      INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    HandoverNo      NVARCHAR(20)    NOT NULL,
    ContractId      INT             NOT NULL,
    LotId           INT             NOT NULL,
    HandoverDate    DATE            NOT NULL,
    InspectionDate  DATE            NULL,      -- 内覧・施主検査
    DefectCount     INT             NOT NULL CONSTRAINT DF_ho_def DEFAULT(0),
    StaffUserId     INT             NULL,
    KeyCount        INT             NOT NULL CONSTRAINT DF_ho_key DEFAULT(0),
    Status          NVARCHAR(10)    NOT NULL CONSTRAINT DF_ho_st DEFAULT(N'PLAN'), -- PLAN/DONE
    Remarks         NVARCHAR(400)   NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_ho_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_ho_no UNIQUE (HandoverNo),
    CONSTRAINT FK_ho_contract FOREIGN KEY (ContractId)  REFERENCES dbo.t_sales_contract(ContractId),
    CONSTRAINT FK_ho_lot      FOREIGN KEY (LotId)       REFERENCES dbo.t_house_lot(LotId),
    CONSTRAINT FK_ho_user     FOREIGN KEY (StaffUserId) REFERENCES dbo.m_user(UserId)
);
GO

/*====================================================================
 * 3. ② 大型モール開発事業
 *==================================================================*/

CREATE TABLE dbo.t_dev_project (
    DevProjectId    INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    ProjectNo       NVARCHAR(20)    NOT NULL,
    ProjectName     NVARCHAR(100)   NOT NULL,
    Prefecture      NVARCHAR(10)    NULL,
    Address         NVARCHAR(200)   NULL,
    SiteArea        DECIMAL(14,2)   NOT NULL CONSTRAINT DF_dev_site DEFAULT(0),
    TotalFloorArea  DECIMAL(14,2)   NOT NULL CONSTRAINT DF_dev_gfa DEFAULT(0),
    LeasableArea    DECIMAL(14,2)   NOT NULL CONSTRAINT DF_dev_gla DEFAULT(0),
    PlannedOpenDate DATE            NULL,
    ActualOpenDate  DATE            NULL,
    TotalInvestment DECIMAL(18,2)   NOT NULL CONSTRAINT DF_dev_inv DEFAULT(0),
    ActualCost      DECIMAL(18,2)   NOT NULL CONSTRAINT DF_dev_cost DEFAULT(0),
    TargetNoi       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_dev_noi DEFAULT(0),  -- 年間目標 NOI
    Status          NVARCHAR(12)    NOT NULL CONSTRAINT DF_dev_st DEFAULT(N'PLAN'),
        -- PLAN/PENDING/APPROVED/LAND/DESIGN/BUILDING/OPENED/CLOSED
    ManagerUserId   INT             NULL,
    DepartmentId    INT             NULL,
    Remarks         NVARCHAR(400)   NULL,
    CreatedBy       INT             NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_dev_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_dev_no UNIQUE (ProjectNo),
    CONSTRAINT FK_dev_user FOREIGN KEY (ManagerUserId) REFERENCES dbo.m_user(UserId),
    CONSTRAINT FK_dev_dept FOREIGN KEY (DepartmentId)  REFERENCES dbo.m_department(DepartmentId),
    CONSTRAINT FK_dev_crt  FOREIGN KEY (CreatedBy)     REFERENCES dbo.m_user(UserId)
);
GO

/* 工事・予算・発注・原価から開発プロジェクトへの参照を、ここで有効にする。 */
ALTER TABLE dbo.t_construction
    ADD CONSTRAINT FK_con_dev FOREIGN KEY (DevProjectId) REFERENCES dbo.t_dev_project(DevProjectId);
ALTER TABLE dbo.t_budget
    ADD CONSTRAINT FK_bud_dev FOREIGN KEY (DevProjectId) REFERENCES dbo.t_dev_project(DevProjectId);
ALTER TABLE dbo.t_purchase_order
    ADD CONSTRAINT FK_po_dev  FOREIGN KEY (DevProjectId) REFERENCES dbo.t_dev_project(DevProjectId);
ALTER TABLE dbo.t_cost_actual
    ADD CONSTRAINT FK_cost_dev FOREIGN KEY (DevProjectId) REFERENCES dbo.t_dev_project(DevProjectId);
GO

CREATE TABLE dbo.t_dev_phase (
    PhaseId         INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    DevProjectId    INT             NOT NULL,
    StepNo          INT             NOT NULL,
    PhaseName       NVARCHAR(40)    NOT NULL,  -- 用地取得/基本設計/実施設計/確認申請/施工/テナント工事/開業
    PlannedStart    DATE            NULL,
    PlannedEnd      DATE            NULL,
    ActualStart     DATE            NULL,
    ActualEnd       DATE            NULL,
    BudgetAmount    DECIMAL(18,2)   NOT NULL CONSTRAINT DF_ph_bud DEFAULT(0),
    ActualAmount    DECIMAL(18,2)   NOT NULL CONSTRAINT DF_ph_act DEFAULT(0),
    ProgressRate    DECIMAL(5,2)    NOT NULL CONSTRAINT DF_ph_prog DEFAULT(0),
    Status          NVARCHAR(10)    NOT NULL CONSTRAINT DF_ph_st DEFAULT(N'PLAN'),
    Note            NVARCHAR(400)   NULL,
    CONSTRAINT FK_ph_dev FOREIGN KEY (DevProjectId) REFERENCES dbo.t_dev_project(DevProjectId) ON DELETE CASCADE
);
GO

/* 資金調達・投資計画。 */
CREATE TABLE dbo.t_dev_funding (
    FundingId       INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    DevProjectId    INT             NOT NULL,
    FundingType     NVARCHAR(12)    NOT NULL,  -- LOAN/BOND/EQUITY/SUBSIDY/INTERNAL
    PartnerId       INT             NULL,      -- 金融機関等
    Amount          DECIMAL(18,2)   NOT NULL,
    InterestRate    DECIMAL(6,4)    NOT NULL CONSTRAINT DF_fund_rate DEFAULT(0),
    ExecuteDate     DATE            NULL,
    RepayStartDate  DATE            NULL,
    RepayMonths     INT             NOT NULL CONSTRAINT DF_fund_rm DEFAULT(0),
    Status          NVARCHAR(10)    NOT NULL CONSTRAINT DF_fund_st DEFAULT(N'PLAN'),
    Note            NVARCHAR(400)   NULL,
    CONSTRAINT FK_fund_dev     FOREIGN KEY (DevProjectId) REFERENCES dbo.t_dev_project(DevProjectId) ON DELETE CASCADE,
    CONSTRAINT FK_fund_partner FOREIGN KEY (PartnerId)    REFERENCES dbo.m_partner(PartnerId)
);
GO

/* モール施設。開発完了後の運営対象。 */
CREATE TABLE dbo.m_mall (
    MallId          INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    MallCode        NVARCHAR(12)    NOT NULL,
    MallName        NVARCHAR(100)   NOT NULL,
    DevProjectId    INT             NULL,
    Address         NVARCHAR(200)   NULL,
    OpenDate        DATE            NULL,
    FloorCount      INT             NOT NULL CONSTRAINT DF_mall_fc DEFAULT(0),
    LeasableArea    DECIMAL(14,2)   NOT NULL CONSTRAINT DF_mall_gla DEFAULT(0),
    ParkingCount    INT             NOT NULL CONSTRAINT DF_mall_pk DEFAULT(0),
    ManagerUserId   INT             NULL,
    IsActive        BIT             NOT NULL CONSTRAINT DF_mall_act DEFAULT(1),
    CONSTRAINT UQ_mall_code UNIQUE (MallCode),
    CONSTRAINT FK_mall_dev  FOREIGN KEY (DevProjectId)  REFERENCES dbo.t_dev_project(DevProjectId),
    CONSTRAINT FK_mall_user FOREIGN KEY (ManagerUserId) REFERENCES dbo.m_user(UserId)
);
GO

/* テナント区画。 */
CREATE TABLE dbo.m_mall_unit (
    UnitId          INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    MallId          INT             NOT NULL,
    UnitCode        NVARCHAR(16)    NOT NULL,
    UnitName        NVARCHAR(60)    NOT NULL,
    FloorNo         NVARCHAR(6)     NULL,      -- 1F / B1 など
    Area            DECIMAL(12,2)   NOT NULL CONSTRAINT DF_unit_area DEFAULT(0),
    CategoryName    NVARCHAR(40)    NULL,      -- 物販/飲食/サービス/シネマ
    BaseRentPerSqm  DECIMAL(18,2)   NOT NULL CONSTRAINT DF_unit_rent DEFAULT(0),
    Status          NVARCHAR(10)    NOT NULL CONSTRAINT DF_unit_st DEFAULT(N'VACANT'), -- VACANT/OCCUPIED/RESERVED/CLOSED
    CONSTRAINT UQ_unit_code UNIQUE (MallId, UnitCode),
    CONSTRAINT FK_unit_mall FOREIGN KEY (MallId) REFERENCES dbo.m_mall(MallId)
);
GO

/* テナント賃貸借契約。固定賃料 + 歩合賃料 (売上歩合)。 */
CREATE TABLE dbo.t_tenant_contract (
    TenantContractId INT            NOT NULL IDENTITY(1,1) PRIMARY KEY,
    ContractNo      NVARCHAR(20)    NOT NULL,
    UnitId          INT             NOT NULL,
    PartnerId       INT             NOT NULL,          -- テナント
    ShopName        NVARCHAR(100)   NOT NULL,
    ContractDate    DATE            NOT NULL,
    StartDate       DATE            NOT NULL,
    EndDate         DATE            NULL,
    OpenDate        DATE            NULL,
    BaseRent        DECIMAL(18,2)   NOT NULL CONSTRAINT DF_tc_rent DEFAULT(0),   -- 月額固定賃料
    CommonFee       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_tc_cf DEFAULT(0),     -- 共益費
    SalesRatePct    DECIMAL(6,3)    NOT NULL CONSTRAINT DF_tc_rate DEFAULT(0),   -- 歩合率 (%)
    MinGuaranteeRent DECIMAL(18,2)  NOT NULL CONSTRAINT DF_tc_min DEFAULT(0),    -- 最低保証賃料
    DepositAmount   DECIMAL(18,2)   NOT NULL CONSTRAINT DF_tc_dep DEFAULT(0),    -- 保証金
    KeyMoney        DECIMAL(18,2)   NOT NULL CONSTRAINT DF_tc_key DEFAULT(0),    -- 礼金
    Status          NVARCHAR(12)    NOT NULL CONSTRAINT DF_tc_st DEFAULT(N'DRAFT'),
        -- DRAFT/PENDING/APPROVED/ACTIVE/TERMINATED
    TerminateDate   DATE            NULL,
    Remarks         NVARCHAR(400)   NULL,
    CreatedBy       INT             NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_tc_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_tc_no UNIQUE (ContractNo),
    CONSTRAINT FK_tc_unit    FOREIGN KEY (UnitId)    REFERENCES dbo.m_mall_unit(UnitId),
    CONSTRAINT FK_tc_partner FOREIGN KEY (PartnerId) REFERENCES dbo.m_partner(PartnerId),
    CONSTRAINT FK_tc_user    FOREIGN KEY (CreatedBy) REFERENCES dbo.m_user(UserId)
);
GO
CREATE INDEX IX_tc_unit ON dbo.t_tenant_contract(UnitId, Status);
GO

/* テナント売上報告 (歩合賃料の計算元)。 */
CREATE TABLE dbo.t_tenant_sales (
    SalesId         INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    TenantContractId INT            NOT NULL,
    SalesYm         NVARCHAR(6)     NOT NULL,  -- YYYYMM
    SalesAmount     DECIMAL(18,2)   NOT NULL,
    ReportedDate    DATE            NULL,
    RentAmount      DECIMAL(18,2)   NOT NULL CONSTRAINT DF_ts_rent DEFAULT(0),  -- 確定賃料
    InvoiceId       INT             NULL,
    Note            NVARCHAR(200)   NULL,
    CONSTRAINT UQ_ts_ym UNIQUE (TenantContractId, SalesYm),
    CONSTRAINT FK_ts_tc  FOREIGN KEY (TenantContractId) REFERENCES dbo.t_tenant_contract(TenantContractId) ON DELETE CASCADE,
    CONSTRAINT FK_ts_inv FOREIGN KEY (InvoiceId)        REFERENCES dbo.t_invoice(InvoiceId)
);
GO

/*====================================================================
 * 4. ③ 賃貸事業
 *==================================================================*/

CREATE TABLE dbo.m_rental_building (
    BuildingId      INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    BuildingCode    NVARCHAR(12)    NOT NULL,
    BuildingName    NVARCHAR(100)   NOT NULL,
    Address         NVARCHAR(200)   NULL,
    BuildingType    NVARCHAR(12)    NOT NULL CONSTRAINT DF_bld_type DEFAULT(N'APARTMENT'), -- APARTMENT/MANSION/HOUSE/OFFICE
    StructureName   NVARCHAR(20)    NULL,      -- 木造/軽量鉄骨/RC
    BuiltYear       INT             NOT NULL CONSTRAINT DF_bld_year DEFAULT(0),
    RoomCount       INT             NOT NULL CONSTRAINT DF_bld_rc DEFAULT(0),
    OwnerPartnerId  INT             NULL,      -- オーナー (サブリースの場合)
    ManageType      NVARCHAR(10)    NOT NULL CONSTRAINT DF_bld_mt DEFAULT(N'OWNED'), -- OWNED/SUBLEASE/MANAGE
    ManagerUserId   INT             NULL,
    IsActive        BIT             NOT NULL CONSTRAINT DF_bld_act DEFAULT(1),
    CONSTRAINT UQ_bld_code UNIQUE (BuildingCode),
    CONSTRAINT FK_bld_owner FOREIGN KEY (OwnerPartnerId) REFERENCES dbo.m_partner(PartnerId),
    CONSTRAINT FK_bld_user  FOREIGN KEY (ManagerUserId)  REFERENCES dbo.m_user(UserId)
);
GO

CREATE TABLE dbo.m_rental_room (
    RoomId          INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    BuildingId      INT             NOT NULL,
    RoomNo          NVARCHAR(10)    NOT NULL,
    FloorPlan       NVARCHAR(20)    NULL,      -- 1K/2LDK
    Area            DECIMAL(10,2)   NOT NULL CONSTRAINT DF_room_area DEFAULT(0),
    FloorNo         INT             NOT NULL CONSTRAINT DF_room_fl DEFAULT(1),
    Rent            DECIMAL(18,2)   NOT NULL CONSTRAINT DF_room_rent DEFAULT(0),
    CommonFee       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_room_cf DEFAULT(0),
    ParkingFee      DECIMAL(18,2)   NOT NULL CONSTRAINT DF_room_pk DEFAULT(0),
    DepositMonths   DECIMAL(4,1)    NOT NULL CONSTRAINT DF_room_dep DEFAULT(1),
    KeyMoneyMonths  DECIMAL(4,1)    NOT NULL CONSTRAINT DF_room_key DEFAULT(1),
    Status          NVARCHAR(10)    NOT NULL CONSTRAINT DF_room_st DEFAULT(N'VACANT'), -- VACANT/OCCUPIED/RESERVED/REPAIR
    Remarks         NVARCHAR(400)   NULL,
    CONSTRAINT UQ_room_no UNIQUE (BuildingId, RoomNo),
    CONSTRAINT FK_room_bld FOREIGN KEY (BuildingId) REFERENCES dbo.m_rental_building(BuildingId)
);
GO
CREATE INDEX IX_room_status ON dbo.m_rental_room(Status);
GO

/* 入居申込。審査を経て賃貸借契約へ進む。 */
CREATE TABLE dbo.t_rental_application (
    ApplicationId   INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    ApplicationNo   NVARCHAR(20)    NOT NULL,
    RoomId          INT             NOT NULL,
    ApplicantName   NVARCHAR(60)    NOT NULL,
    ApplicantKana   NVARCHAR(60)    NULL,
    Tel             NVARCHAR(20)    NULL,
    Email           NVARCHAR(120)   NULL,
    Occupation      NVARCHAR(60)    NULL,
    AnnualIncome    DECIMAL(18,2)   NOT NULL CONSTRAINT DF_app_inc DEFAULT(0),
    GuarantorName   NVARCHAR(60)    NULL,
    GuaranteeCompanyId INT          NULL,
    ApplicationDate DATE            NOT NULL,
    DesiredMoveIn   DATE            NULL,
    ScreeningResult NVARCHAR(10)    NOT NULL CONSTRAINT DF_app_sc DEFAULT(N'PENDING'), -- PENDING/PASSED/REJECTED
    ScreeningDate   DATE            NULL,
    ScreeningNote   NVARCHAR(400)   NULL,
    StaffUserId     INT             NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_app_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_app_no UNIQUE (ApplicationNo),
    CONSTRAINT FK_app_room  FOREIGN KEY (RoomId)             REFERENCES dbo.m_rental_room(RoomId),
    CONSTRAINT FK_app_guar  FOREIGN KEY (GuaranteeCompanyId) REFERENCES dbo.m_partner(PartnerId),
    CONSTRAINT FK_app_user  FOREIGN KEY (StaffUserId)        REFERENCES dbo.m_user(UserId)
);
GO

CREATE TABLE dbo.t_lease_contract (
    LeaseId         INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    ContractNo      NVARCHAR(20)    NOT NULL,
    RoomId          INT             NOT NULL,
    ApplicationId   INT             NULL,
    PartnerId       INT             NOT NULL,          -- 入居者 (取引先として登録)
    ContractDate    DATE            NOT NULL,
    StartDate       DATE            NOT NULL,
    EndDate         DATE            NOT NULL,
    ContractMonths  INT             NOT NULL CONSTRAINT DF_lc_months DEFAULT(24),
    Rent            DECIMAL(18,2)   NOT NULL,
    CommonFee       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_lc_cf DEFAULT(0),
    ParkingFee      DECIMAL(18,2)   NOT NULL CONSTRAINT DF_lc_pk DEFAULT(0),
    DepositAmount   DECIMAL(18,2)   NOT NULL CONSTRAINT DF_lc_dep DEFAULT(0),
    KeyMoney        DECIMAL(18,2)   NOT NULL CONSTRAINT DF_lc_key DEFAULT(0),
    PaymentDay      TINYINT         NOT NULL CONSTRAINT DF_lc_pd DEFAULT(27),
    RenewalCount    INT             NOT NULL CONSTRAINT DF_lc_rc DEFAULT(0),
    Status          NVARCHAR(12)    NOT NULL CONSTRAINT DF_lc_st DEFAULT(N'DRAFT'),
        -- DRAFT/PENDING/APPROVED/ACTIVE/TERMINATED
    StaffUserId     INT             NULL,
    Remarks         NVARCHAR(400)   NULL,
    CreatedBy       INT             NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_lc_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_lc_no UNIQUE (ContractNo),
    CONSTRAINT FK_lc_room    FOREIGN KEY (RoomId)        REFERENCES dbo.m_rental_room(RoomId),
    CONSTRAINT FK_lc_app     FOREIGN KEY (ApplicationId) REFERENCES dbo.t_rental_application(ApplicationId),
    CONSTRAINT FK_lc_partner FOREIGN KEY (PartnerId)     REFERENCES dbo.m_partner(PartnerId),
    CONSTRAINT FK_lc_user    FOREIGN KEY (StaffUserId)   REFERENCES dbo.m_user(UserId),
    CONSTRAINT FK_lc_crt     FOREIGN KEY (CreatedBy)     REFERENCES dbo.m_user(UserId)
);
GO
CREATE INDEX IX_lc_room ON dbo.t_lease_contract(RoomId, Status);
GO

/* 月次賃料の明細台帳。請求 (t_invoice) と 1 対 1 で結ぶ。 */
CREATE TABLE dbo.t_lease_billing (
    BillingId       INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    LeaseId         INT             NOT NULL,
    BillingYm       NVARCHAR(6)     NOT NULL,
    Rent            DECIMAL(18,2)   NOT NULL CONSTRAINT DF_lb_rent DEFAULT(0),
    CommonFee       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_lb_cf DEFAULT(0),
    ParkingFee      DECIMAL(18,2)   NOT NULL CONSTRAINT DF_lb_pk DEFAULT(0),
    OtherAmount     DECIMAL(18,2)   NOT NULL CONSTRAINT DF_lb_oth DEFAULT(0),
    TotalAmount     DECIMAL(18,2)   NOT NULL CONSTRAINT DF_lb_tot DEFAULT(0),
    InvoiceId       INT             NULL,
    Note            NVARCHAR(200)   NULL,
    CONSTRAINT UQ_lb_ym UNIQUE (LeaseId, BillingYm),
    CONSTRAINT FK_lb_lease FOREIGN KEY (LeaseId)   REFERENCES dbo.t_lease_contract(LeaseId) ON DELETE CASCADE,
    CONSTRAINT FK_lb_inv   FOREIGN KEY (InvoiceId) REFERENCES dbo.t_invoice(InvoiceId)
);
GO

/* 解約・敷金精算。 */
CREATE TABLE dbo.t_lease_termination (
    TerminationId   INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    LeaseId         INT             NOT NULL,
    NoticeDate      DATE            NOT NULL,
    MoveOutDate     DATE            NOT NULL,
    Reason          NVARCHAR(200)   NULL,
    DepositAmount   DECIMAL(18,2)   NOT NULL CONSTRAINT DF_lt_dep DEFAULT(0),
    RestorationCost DECIMAL(18,2)   NOT NULL CONSTRAINT DF_lt_rest DEFAULT(0),  -- 原状回復費
    UnpaidAmount    DECIMAL(18,2)   NOT NULL CONSTRAINT DF_lt_unp DEFAULT(0),
    RefundAmount    DECIMAL(18,2)   NOT NULL CONSTRAINT DF_lt_ref DEFAULT(0),   -- 返還額 (マイナスなら追加請求)
    SettledDate     DATE            NULL,
    Status          NVARCHAR(10)    NOT NULL CONSTRAINT DF_lt_st DEFAULT(N'NOTICE'), -- NOTICE/MOVEOUT/SETTLED
    StaffUserId     INT             NULL,
    Remarks         NVARCHAR(400)   NULL,
    CONSTRAINT FK_lt_lease FOREIGN KEY (LeaseId)     REFERENCES dbo.t_lease_contract(LeaseId),
    CONSTRAINT FK_lt_user  FOREIGN KEY (StaffUserId) REFERENCES dbo.m_user(UserId)
);
GO

/*====================================================================
 * 5. ④ 高齢者施設管理事業
 *==================================================================*/

CREATE TABLE dbo.m_care_facility (
    FacilityId      INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    FacilityCode    NVARCHAR(12)    NOT NULL,
    FacilityName    NVARCHAR(100)   NOT NULL,
    FacilityType    NVARCHAR(20)    NOT NULL,  -- SERVICED(サ高住)/PAID_NURSING(介護付有料)/PAID_RESID(住宅型)/GROUP_HOME
    Address         NVARCHAR(200)   NULL,
    Tel             NVARCHAR(20)    NULL,
    OpenDate        DATE            NULL,
    Capacity        INT             NOT NULL CONSTRAINT DF_fac_cap DEFAULT(0),
    StaffCount      INT             NOT NULL CONSTRAINT DF_fac_sc DEFAULT(0),
    LicenseNo       NVARCHAR(30)    NULL,      -- 指定介護事業所番号
    ManagerUserId   INT             NULL,
    IsActive        BIT             NOT NULL CONSTRAINT DF_fac_act DEFAULT(1),
    CONSTRAINT UQ_fac_code UNIQUE (FacilityCode),
    CONSTRAINT FK_fac_user FOREIGN KEY (ManagerUserId) REFERENCES dbo.m_user(UserId)
);
GO

CREATE TABLE dbo.m_care_room (
    CareRoomId      INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    FacilityId      INT             NOT NULL,
    RoomNo          NVARCHAR(10)    NOT NULL,
    RoomType        NVARCHAR(12)    NOT NULL CONSTRAINT DF_croom_t DEFAULT(N'SINGLE'), -- SINGLE/COUPLE/CARE
    FloorNo         INT             NOT NULL CONSTRAINT DF_croom_fl DEFAULT(1),
    Area            DECIMAL(10,2)   NOT NULL CONSTRAINT DF_croom_area DEFAULT(0),
    Rent            DECIMAL(18,2)   NOT NULL CONSTRAINT DF_croom_rent DEFAULT(0),
    CommonFee       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_croom_cf DEFAULT(0),
    MealFee         DECIMAL(18,2)   NOT NULL CONSTRAINT DF_croom_meal DEFAULT(0),
    Status          NVARCHAR(10)    NOT NULL CONSTRAINT DF_croom_st DEFAULT(N'VACANT'),
    CONSTRAINT UQ_croom_no UNIQUE (FacilityId, RoomNo),
    CONSTRAINT FK_croom_fac FOREIGN KEY (FacilityId) REFERENCES dbo.m_care_facility(FacilityId)
);
GO

/* 介護サービス品目。介護保険の自己負担割合を掛けて請求する。 */
CREATE TABLE dbo.m_care_service (
    CareServiceId   INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    ServiceCode     NVARCHAR(12)    NOT NULL,
    ServiceName     NVARCHAR(60)    NOT NULL,
    ServiceType     NVARCHAR(12)    NOT NULL,  -- INSURED(介護保険)/PRIVATE(自費)
    UnitPoint       INT             NOT NULL CONSTRAINT DF_cs_pt DEFAULT(0),   -- 介護報酬 単位数
    UnitPrice       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_cs_up DEFAULT(0),   -- 自費サービスの単価
    UnitName        NVARCHAR(10)    NULL,
    IsActive        BIT             NOT NULL CONSTRAINT DF_cs_act DEFAULT(1),
    CONSTRAINT UQ_cs_code UNIQUE (ServiceCode)
);
GO

/* 入居者 (利用者)。 */
CREATE TABLE dbo.t_resident (
    ResidentId      INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    ResidentNo      NVARCHAR(20)    NOT NULL,
    ResidentName    NVARCHAR(60)    NOT NULL,
    ResidentKana    NVARCHAR(60)    NULL,
    Gender          NVARCHAR(2)     NULL,      -- M/F
    BirthDate       DATE            NULL,
    CareLevel       NVARCHAR(10)    NOT NULL CONSTRAINT DF_res_cl DEFAULT(N'SELF'),
        -- SELF(自立)/SUPPORT1/SUPPORT2/CARE1..CARE5
    InsuranceNo     NVARCHAR(20)    NULL,      -- 被保険者番号
    CopayRate       DECIMAL(4,2)    NOT NULL CONSTRAINT DF_res_cp DEFAULT(0.10), -- 自己負担割合
    FamilyName      NVARCHAR(60)    NULL,      -- 身元引受人
    FamilyTel       NVARCHAR(20)    NULL,
    FamilyRelation  NVARCHAR(20)    NULL,
    PartnerId       INT             NULL,      -- 請求先 (取引先)
    Status          NVARCHAR(10)    NOT NULL CONSTRAINT DF_res_st DEFAULT(N'ACTIVE'), -- ACTIVE/LEFT/DECEASED
    Remarks         NVARCHAR(400)   NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_res_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_res_no UNIQUE (ResidentNo),
    CONSTRAINT FK_res_partner FOREIGN KEY (PartnerId) REFERENCES dbo.m_partner(PartnerId)
);
GO

CREATE TABLE dbo.t_care_contract (
    CareContractId  INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    ContractNo      NVARCHAR(20)    NOT NULL,
    ResidentId      INT             NOT NULL,
    CareRoomId      INT             NOT NULL,
    ContractDate    DATE            NOT NULL,
    MoveInDate      DATE            NOT NULL,
    MoveOutDate     DATE            NULL,
    EntranceFee     DECIMAL(18,2)   NOT NULL CONSTRAINT DF_cc_ent DEFAULT(0),   -- 入居一時金
    Rent            DECIMAL(18,2)   NOT NULL CONSTRAINT DF_cc_rent DEFAULT(0),
    CommonFee       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_cc_cf DEFAULT(0),
    MealFee         DECIMAL(18,2)   NOT NULL CONSTRAINT DF_cc_meal DEFAULT(0),
    Status          NVARCHAR(12)    NOT NULL CONSTRAINT DF_cc_st DEFAULT(N'DRAFT'),
        -- DRAFT/PENDING/APPROVED/ACTIVE/TERMINATED
    StaffUserId     INT             NULL,
    Remarks         NVARCHAR(400)   NULL,
    CreatedBy       INT             NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_cc_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_cc_no UNIQUE (ContractNo),
    CONSTRAINT FK_cc_res  FOREIGN KEY (ResidentId)  REFERENCES dbo.t_resident(ResidentId),
    CONSTRAINT FK_cc_room FOREIGN KEY (CareRoomId)  REFERENCES dbo.m_care_room(CareRoomId),
    CONSTRAINT FK_cc_user FOREIGN KEY (StaffUserId) REFERENCES dbo.m_user(UserId),
    CONSTRAINT FK_cc_crt  FOREIGN KEY (CreatedBy)   REFERENCES dbo.m_user(UserId)
);
GO
CREATE INDEX IX_cc_room ON dbo.t_care_contract(CareRoomId, Status);
GO

/* 介護サービス利用実績。月次請求の明細元。 */
CREATE TABLE dbo.t_care_usage (
    UsageId         INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    CareContractId  INT             NOT NULL,
    CareServiceId   INT             NOT NULL,
    UsageDate       DATE            NOT NULL,
    Quantity        DECIMAL(10,2)   NOT NULL CONSTRAINT DF_cu_qty DEFAULT(1),
    Points          INT             NOT NULL CONSTRAINT DF_cu_pt DEFAULT(0),
    Amount          DECIMAL(18,2)   NOT NULL CONSTRAINT DF_cu_amt DEFAULT(0),   -- 自己負担額
    BillingYm       NVARCHAR(6)     NOT NULL,
    InvoiceId       INT             NULL,
    StaffUserId     INT             NULL,
    Note            NVARCHAR(200)   NULL,
    CONSTRAINT FK_cu_cc   FOREIGN KEY (CareContractId) REFERENCES dbo.t_care_contract(CareContractId) ON DELETE CASCADE,
    CONSTRAINT FK_cu_svc  FOREIGN KEY (CareServiceId)  REFERENCES dbo.m_care_service(CareServiceId),
    CONSTRAINT FK_cu_inv  FOREIGN KEY (InvoiceId)      REFERENCES dbo.t_invoice(InvoiceId),
    CONSTRAINT FK_cu_user FOREIGN KEY (StaffUserId)    REFERENCES dbo.m_user(UserId)
);
GO
CREATE INDEX IX_cu_ym ON dbo.t_care_usage(BillingYm, CareContractId);
GO

/* 職員シフト。人員配置基準 (3:1 等) の確認に使う。 */
CREATE TABLE dbo.t_staff_shift (
    ShiftId         INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    FacilityId      INT             NOT NULL,
    ShiftDate       DATE            NOT NULL,
    UserId          INT             NOT NULL,
    ShiftType       NVARCHAR(10)    NOT NULL,  -- DAY/EVENING/NIGHT/OFF
    StartTime       TIME(0)         NULL,
    EndTime         TIME(0)         NULL,
    JobType         NVARCHAR(20)    NULL,      -- 介護職員/看護職員/生活相談員/機能訓練指導員
    Note            NVARCHAR(200)   NULL,
    CONSTRAINT UQ_shift UNIQUE (FacilityId, ShiftDate, UserId),
    CONSTRAINT FK_shift_fac  FOREIGN KEY (FacilityId) REFERENCES dbo.m_care_facility(FacilityId),
    CONSTRAINT FK_shift_user FOREIGN KEY (UserId)     REFERENCES dbo.m_user(UserId)
);
GO

/*====================================================================
 * 6. ⑤ アフター定期メンテナンス事業
 *==================================================================*/

CREATE TABLE dbo.m_warranty_type (
    WarrantyTypeId  INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    WarrantyCode    NVARCHAR(12)    NOT NULL,
    WarrantyName    NVARCHAR(60)    NOT NULL,  -- 構造耐力上主要な部分/雨水の浸入を防止する部分/設備機器/シロアリ
    WarrantyMonths  INT             NOT NULL,  -- 保証期間 (月)
    IsStatutory     BIT             NOT NULL CONSTRAINT DF_wt_stat DEFAULT(0),  -- 品確法の 10 年保証か
    Remarks         NVARCHAR(400)   NULL,
    CONSTRAINT UQ_wt_code UNIQUE (WarrantyCode)
);
GO

/* 定期点検の計画マスタ。引渡しからの経過月で点検を自動生成する。 */
CREATE TABLE dbo.m_inspection_plan (
    PlanId          INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    PlanCode        NVARCHAR(12)    NOT NULL,
    PlanName        NVARCHAR(40)    NOT NULL,  -- 3か月点検/6か月点検/1年点検/2年点検/5年点検/10年点検
    ElapsedMonths   INT             NOT NULL,
    IsFree          BIT             NOT NULL CONSTRAINT DF_ip_free DEFAULT(1),  -- 無償点検か
    StandardFee     DECIMAL(18,2)   NOT NULL CONSTRAINT DF_ip_fee DEFAULT(0),
    SortOrder       INT             NOT NULL CONSTRAINT DF_ip_sort DEFAULT(0),
    IsActive        BIT             NOT NULL CONSTRAINT DF_ip_act DEFAULT(1),
    CONSTRAINT UQ_ip_code UNIQUE (PlanCode)
);
GO

/* 引渡し物件台帳。① の引渡しから生成され、⑤ の管理単位になる。 */
CREATE TABLE dbo.t_delivered_property (
    PropertyId      INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    PropertyNo      NVARCHAR(20)    NOT NULL,
    LotId           INT             NULL,
    HandoverId      INT             NULL,
    PropertyName    NVARCHAR(100)   NOT NULL,
    Address         NVARCHAR(200)   NULL,
    OwnerPartnerId  INT             NOT NULL,
    DeliveryDate    DATE            NOT NULL,
    BuildingArea    DECIMAL(12,2)   NOT NULL CONSTRAINT DF_dp_area DEFAULT(0),
    FloorPlan       NVARCHAR(20)    NULL,
    ChargeUserId    INT             NULL,      -- アフター担当
    MaintenanceFee  DECIMAL(18,2)   NOT NULL CONSTRAINT DF_dp_fee DEFAULT(0),  -- 年間メンテナンス料 (有償契約時)
    IsUnderContract BIT             NOT NULL CONSTRAINT DF_dp_uc DEFAULT(0),   -- 有償メンテ契約の有無
    Status          NVARCHAR(10)    NOT NULL CONSTRAINT DF_dp_st DEFAULT(N'ACTIVE'), -- ACTIVE/CLOSED
    Remarks         NVARCHAR(400)   NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_dp_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_dp_no UNIQUE (PropertyNo),
    CONSTRAINT FK_dp_lot   FOREIGN KEY (LotId)          REFERENCES dbo.t_house_lot(LotId),
    CONSTRAINT FK_dp_ho    FOREIGN KEY (HandoverId)     REFERENCES dbo.t_handover(HandoverId),
    CONSTRAINT FK_dp_owner FOREIGN KEY (OwnerPartnerId) REFERENCES dbo.m_partner(PartnerId),
    CONSTRAINT FK_dp_user  FOREIGN KEY (ChargeUserId)   REFERENCES dbo.m_user(UserId)
);
GO
CREATE INDEX IX_dp_owner ON dbo.t_delivered_property(OwnerPartnerId);
GO

CREATE TABLE dbo.t_warranty (
    WarrantyId      INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    PropertyId      INT             NOT NULL,
    WarrantyTypeId  INT             NOT NULL,
    StartDate       DATE            NOT NULL,
    EndDate         DATE            NOT NULL,
    CertificateNo   NVARCHAR(30)    NULL,
    InsurerName     NVARCHAR(60)    NULL,      -- 住宅瑕疵担保責任保険の引受法人
    Note            NVARCHAR(400)   NULL,
    CONSTRAINT FK_war_prop FOREIGN KEY (PropertyId)     REFERENCES dbo.t_delivered_property(PropertyId) ON DELETE CASCADE,
    CONSTRAINT FK_war_type FOREIGN KEY (WarrantyTypeId) REFERENCES dbo.m_warranty_type(WarrantyTypeId)
);
GO
CREATE INDEX IX_war_end ON dbo.t_warranty(EndDate);
GO

/* 定期点検。予定の自動生成 → 実施記録。 */
CREATE TABLE dbo.t_inspection (
    InspectionId    INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    InspectionNo    NVARCHAR(40)    NOT NULL,   -- 物件番号 + 点検計画から組み立てるため長め
    PropertyId      INT             NOT NULL,
    PlanId          INT             NOT NULL,
    ScheduledDate   DATE            NOT NULL,
    ActualDate      DATE            NULL,
    StaffUserId     INT             NULL,
    Status          NVARCHAR(12)    NOT NULL CONSTRAINT DF_insp_st DEFAULT(N'SCHEDULED'),
        -- SCHEDULED/CONTACTED/DONE/SKIPPED
    ResultSummary   NVARCHAR(400)   NULL,
    DefectFound     INT             NOT NULL CONSTRAINT DF_insp_df DEFAULT(0),
    FeeAmount       DECIMAL(18,2)   NOT NULL CONSTRAINT DF_insp_fee DEFAULT(0),
    InvoiceId       INT             NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_insp_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_insp_no UNIQUE (InspectionNo),
    CONSTRAINT UQ_insp_prop_plan UNIQUE (PropertyId, PlanId),
    CONSTRAINT FK_insp_prop FOREIGN KEY (PropertyId)  REFERENCES dbo.t_delivered_property(PropertyId) ON DELETE CASCADE,
    CONSTRAINT FK_insp_plan FOREIGN KEY (PlanId)      REFERENCES dbo.m_inspection_plan(PlanId),
    CONSTRAINT FK_insp_user FOREIGN KEY (StaffUserId) REFERENCES dbo.m_user(UserId),
    CONSTRAINT FK_insp_inv  FOREIGN KEY (InvoiceId)   REFERENCES dbo.t_invoice(InvoiceId)
);
GO
CREATE INDEX IX_insp_sched ON dbo.t_inspection(ScheduledDate, Status);
GO

CREATE TABLE dbo.t_inspection_item (
    ItemId          INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    InspectionId    INT             NOT NULL,
    LineNumber          INT             NOT NULL,
    PartName        NVARCHAR(40)    NOT NULL,  -- 基礎/外壁/屋根/床/建具/給排水/電気
    CheckResult     NVARCHAR(10)    NOT NULL CONSTRAINT DF_ii_res DEFAULT(N'OK'), -- OK/NG/NA
    Note            NVARCHAR(400)   NULL,
    CONSTRAINT FK_ii_insp FOREIGN KEY (InspectionId) REFERENCES dbo.t_inspection(InspectionId) ON DELETE CASCADE
);
GO

/* 不具合受付。点検由来と顧客申告の両方。 */
CREATE TABLE dbo.t_defect (
    DefectId        INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    DefectNo        NVARCHAR(40)    NOT NULL,
    PropertyId      INT             NOT NULL,
    InspectionId    INT             NULL,
    ReceivedDate    DATE            NOT NULL,
    ReceivedBy      INT             NULL,
    ReceiveType     NVARCHAR(12)    NOT NULL CONSTRAINT DF_def_rt DEFAULT(N'CALL'), -- CALL/WEB/INSPECTION/VISIT
    PartName        NVARCHAR(40)    NULL,
    Description     NVARCHAR(1000)  NOT NULL,
    Severity        NVARCHAR(10)    NOT NULL CONSTRAINT DF_def_sev DEFAULT(N'MIDDLE'), -- HIGH/MIDDLE/LOW
    IsWarranty      BIT             NOT NULL CONSTRAINT DF_def_war DEFAULT(0),  -- 保証範囲内か (無償対応)
    WarrantyTypeId  INT             NULL,
    Status          NVARCHAR(12)    NOT NULL CONSTRAINT DF_def_st DEFAULT(N'RECEIVED'),
        -- RECEIVED/SURVEY/REPAIRING/DONE/REJECTED
    ChargeUserId    INT             NULL,
    DueDate         DATE            NULL,
    ClosedDate      DATE            NULL,
    Remarks         NVARCHAR(400)   NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_def_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_def_no UNIQUE (DefectNo),
    CONSTRAINT FK_def_prop FOREIGN KEY (PropertyId)     REFERENCES dbo.t_delivered_property(PropertyId),
    CONSTRAINT FK_def_insp FOREIGN KEY (InspectionId)   REFERENCES dbo.t_inspection(InspectionId),
    CONSTRAINT FK_def_war  FOREIGN KEY (WarrantyTypeId) REFERENCES dbo.m_warranty_type(WarrantyTypeId),
    CONSTRAINT FK_def_rcv  FOREIGN KEY (ReceivedBy)     REFERENCES dbo.m_user(UserId),
    CONSTRAINT FK_def_user FOREIGN KEY (ChargeUserId)   REFERENCES dbo.m_user(UserId)
);
GO
CREATE INDEX IX_def_status ON dbo.t_defect(Status, PropertyId);
GO

/* 補修工事依頼。無償 (保証内) / 有償 (顧客請求) を分ける。 */
CREATE TABLE dbo.t_repair_order (
    RepairOrderId   INT             NOT NULL IDENTITY(1,1) PRIMARY KEY,
    RepairNo        NVARCHAR(20)    NOT NULL,
    DefectId        INT             NULL,
    PropertyId      INT             NOT NULL,
    OrderDate       DATE            NOT NULL,
    SubconId        INT             NULL,      -- 施工協力業者
    Description     NVARCHAR(1000)  NOT NULL,
    PlannedDate     DATE            NULL,
    CompletedDate   DATE            NULL,
    IsChargeable    BIT             NOT NULL CONSTRAINT DF_ro_chg DEFAULT(0),  -- 有償か
    EstimateAmount  DECIMAL(18,2)   NOT NULL CONSTRAINT DF_ro_est DEFAULT(0),
    CostAmount      DECIMAL(18,2)   NOT NULL CONSTRAINT DF_ro_cost DEFAULT(0), -- 外注原価
    BillingAmount   DECIMAL(18,2)   NOT NULL CONSTRAINT DF_ro_bill DEFAULT(0), -- 顧客請求額
    InvoiceId       INT             NULL,
    Status          NVARCHAR(12)    NOT NULL CONSTRAINT DF_ro_st DEFAULT(N'DRAFT'),
        -- DRAFT/PENDING/APPROVED/WORKING/COMPLETED/CANCELED
    ChargeUserId    INT             NULL,
    Remarks         NVARCHAR(400)   NULL,
    CreatedBy       INT             NULL,
    CreatedAt       DATETIME2(0)    NOT NULL CONSTRAINT DF_ro_crt DEFAULT(SYSDATETIME()),
    CONSTRAINT UQ_ro_no UNIQUE (RepairNo),
    CONSTRAINT FK_ro_defect FOREIGN KEY (DefectId)     REFERENCES dbo.t_defect(DefectId),
    CONSTRAINT FK_ro_prop   FOREIGN KEY (PropertyId)   REFERENCES dbo.t_delivered_property(PropertyId),
    CONSTRAINT FK_ro_subcon FOREIGN KEY (SubconId)     REFERENCES dbo.m_partner(PartnerId),
    CONSTRAINT FK_ro_inv    FOREIGN KEY (InvoiceId)    REFERENCES dbo.t_invoice(InvoiceId),
    CONSTRAINT FK_ro_user   FOREIGN KEY (ChargeUserId) REFERENCES dbo.m_user(UserId),
    CONSTRAINT FK_ro_crt    FOREIGN KEY (CreatedBy)    REFERENCES dbo.m_user(UserId)
);
GO
CREATE INDEX IX_ro_status ON dbo.t_repair_order(Status, PropertyId);
GO

/* 発注・原価から補修工事への参照を有効にする。 */
ALTER TABLE dbo.t_purchase_order
    ADD CONSTRAINT FK_po_repair FOREIGN KEY (RepairOrderId) REFERENCES dbo.t_repair_order(RepairOrderId);
ALTER TABLE dbo.t_cost_actual
    ADD CONSTRAINT FK_cost_repair FOREIGN KEY (RepairOrderId) REFERENCES dbo.t_repair_order(RepairOrderId);
GO

/*====================================================================
 * 7. ビュー
 *==================================================================*/

/* 戸建 : 区画別の採算。売上 (契約) - 原価 (土地按分 + 実際原価)。 */
CREATE VIEW dbo.v_lot_profit
AS
SELECT
    l.LotId,
    l.LotNo,
    l.LotName,
    l.Status,
    s.SubdivisionName,
    l.ListPrice,
    c.ContractId,
    c.ContractNo,
    ISNULL(c.TotalAmount, 0)                                        AS ContractAmount,
    l.LandCost,
    ISNULL(ca.ActualCost, 0)                                        AS ActualCost,
    l.LandCost + ISNULL(ca.ActualCost, 0)                           AS TotalCost,
    ISNULL(c.TotalAmount, 0) - (l.LandCost + ISNULL(ca.ActualCost, 0)) AS GrossProfit
FROM dbo.t_house_lot l
LEFT JOIN dbo.m_subdivision s ON s.SubdivisionId = l.SubdivisionId
LEFT JOIN dbo.t_sales_contract c
       ON c.LotId = l.LotId AND c.Status IN (N'APPROVED', N'DELIVERED')
OUTER APPLY (
    SELECT SUM(x.Amount) AS ActualCost
    FROM dbo.t_cost_actual x
    WHERE x.LotId = l.LotId
) ca;
GO

/* 賃貸 : 建物別の稼働率。 */
CREATE VIEW dbo.v_rental_occupancy
AS
SELECT
    b.BuildingId,
    b.BuildingCode,
    b.BuildingName,
    COUNT(r.RoomId)                                                      AS RoomCount,
    SUM(CASE WHEN r.Status = N'OCCUPIED' THEN 1 ELSE 0 END)              AS OccupiedCount,
    SUM(CASE WHEN r.Status = N'VACANT'   THEN 1 ELSE 0 END)              AS VacantCount,
    CAST(CASE WHEN COUNT(r.RoomId) = 0 THEN 0
         ELSE 100.0 * SUM(CASE WHEN r.Status = N'OCCUPIED' THEN 1 ELSE 0 END) / COUNT(r.RoomId)
         END AS DECIMAL(5,1))                                            AS OccupancyRate,
    SUM(CASE WHEN r.Status = N'OCCUPIED' THEN r.Rent + r.CommonFee ELSE 0 END) AS MonthlyRentTotal,
    SUM(r.Rent + r.CommonFee)                                            AS PotentialRentTotal
FROM dbo.m_rental_building b
LEFT JOIN dbo.m_rental_room r ON r.BuildingId = b.BuildingId
GROUP BY b.BuildingId, b.BuildingCode, b.BuildingName;
GO

/* 滞納一覧。期日を過ぎた未入金の請求。 */
CREATE VIEW dbo.v_arrears
AS
SELECT
    i.InvoiceId,
    i.InvoiceNo,
    i.SegmentCode,
    g.SegmentName,
    i.PartnerId,
    p.PartnerName,
    i.BillingYm,
    i.Subject,
    i.TotalAmount,
    i.ReceivedAmount,
    i.TotalAmount - i.ReceivedAmount                        AS UnpaidAmount,
    i.DueDate,
    DATEDIFF(DAY, i.DueDate, CAST(SYSDATETIME() AS DATE))   AS OverdueDays
FROM dbo.t_invoice i
INNER JOIN dbo.m_partner p ON p.PartnerId = i.PartnerId
INNER JOIN dbo.m_segment g ON g.SegmentCode = i.SegmentCode
WHERE i.Status IN (N'OPEN', N'PARTIAL')
  AND i.DueDate IS NOT NULL
  AND i.DueDate < CAST(SYSDATETIME() AS DATE);
GO

/* 高齢者施設 : 施設別の入居率。 */
CREATE VIEW dbo.v_care_occupancy
AS
SELECT
    f.FacilityId,
    f.FacilityCode,
    f.FacilityName,
    f.FacilityType,
    f.Capacity,
    COUNT(r.CareRoomId)                                             AS RoomCount,
    SUM(CASE WHEN r.Status = N'OCCUPIED' THEN 1 ELSE 0 END)         AS OccupiedCount,
    CAST(CASE WHEN COUNT(r.CareRoomId) = 0 THEN 0
         ELSE 100.0 * SUM(CASE WHEN r.Status = N'OCCUPIED' THEN 1 ELSE 0 END) / COUNT(r.CareRoomId)
         END AS DECIMAL(5,1))                                       AS OccupancyRate,
    f.StaffCount
FROM dbo.m_care_facility f
LEFT JOIN dbo.m_care_room r ON r.FacilityId = f.FacilityId
GROUP BY f.FacilityId, f.FacilityCode, f.FacilityName, f.FacilityType, f.Capacity, f.StaffCount;
GO

/* アフター : 点検予定一覧 (期日超過の判定つき)。 */
CREATE VIEW dbo.v_inspection_due
AS
SELECT
    i.InspectionId,
    i.InspectionNo,
    i.PropertyId,
    d.PropertyNo,
    d.PropertyName,
    d.Address,
    p.PartnerName                                           AS OwnerName,
    p.Tel                                                   AS OwnerTel,
    pl.PlanName,
    i.ScheduledDate,
    i.ActualDate,
    i.Status,
    i.DefectFound,
    u.UserName                                              AS StaffName,
    DATEDIFF(DAY, i.ScheduledDate, CAST(SYSDATETIME() AS DATE)) AS ElapsedDays
FROM dbo.t_inspection i
INNER JOIN dbo.t_delivered_property d ON d.PropertyId = i.PropertyId
INNER JOIN dbo.m_partner p            ON p.PartnerId  = d.OwnerPartnerId
INNER JOIN dbo.m_inspection_plan pl   ON pl.PlanId    = i.PlanId
LEFT  JOIN dbo.m_user u               ON u.UserId     = i.StaffUserId;
GO

/* モール開発 : プロジェクト別の投資消化状況。 */
CREATE VIEW dbo.v_dev_project_cost
AS
SELECT
    d.DevProjectId,
    d.ProjectNo,
    d.ProjectName,
    d.Status,
    d.TotalInvestment,
    ISNULL(c.ActualCost, 0)                                     AS ActualCost,
    d.TotalInvestment - ISNULL(c.ActualCost, 0)                 AS RemainingBudget,
    CAST(CASE WHEN d.TotalInvestment = 0 THEN 0
         ELSE 100.0 * ISNULL(c.ActualCost, 0) / d.TotalInvestment
         END AS DECIMAL(5,1))                                   AS CostRate,
    ISNULL(f.FundingAmount, 0)                                  AS FundingAmount,
    ISNULL(t.TenantCount, 0)                                    AS TenantCount,
    ISNULL(t.MonthlyRent, 0)                                    AS MonthlyRent,
    d.TargetNoi
FROM dbo.t_dev_project d
OUTER APPLY (SELECT SUM(x.Amount) AS ActualCost FROM dbo.t_cost_actual x WHERE x.DevProjectId = d.DevProjectId) c
OUTER APPLY (SELECT SUM(x.Amount) AS FundingAmount FROM dbo.t_dev_funding x WHERE x.DevProjectId = d.DevProjectId) f
OUTER APPLY (
    SELECT COUNT(*) AS TenantCount, SUM(tc.BaseRent + tc.CommonFee) AS MonthlyRent
    FROM dbo.t_tenant_contract tc
    INNER JOIN dbo.m_mall_unit mu ON mu.UnitId = tc.UnitId
    INNER JOIN dbo.m_mall mm      ON mm.MallId = mu.MallId
    WHERE mm.DevProjectId = d.DevProjectId AND tc.Status = N'ACTIVE'
) t;
GO

/* セグメント別損益 (請求ベースの売上と、原価実績)。 */
CREATE VIEW dbo.v_segment_pl
AS
SELECT
    g.SegmentCode,
    g.SegmentName,
    ISNULL(s.SalesAmount, 0)                            AS SalesAmount,
    ISNULL(c.CostAmount, 0)                             AS CostAmount,
    ISNULL(s.SalesAmount, 0) - ISNULL(c.CostAmount, 0)  AS GrossProfit,
    ISNULL(s.InvoiceCount, 0)                           AS InvoiceCount,
    ISNULL(r.UnpaidAmount, 0)                           AS UnpaidAmount
FROM dbo.m_segment g
OUTER APPLY (
    SELECT SUM(i.SubTotal) AS SalesAmount, COUNT(*) AS InvoiceCount
    FROM dbo.t_invoice i
    WHERE i.SegmentCode = g.SegmentCode AND i.Status <> N'CANCELED'
) s
OUTER APPLY (
    SELECT SUM(x.Amount) AS CostAmount
    FROM dbo.t_cost_actual x
    WHERE x.SegmentCode = g.SegmentCode
) c
OUTER APPLY (
    SELECT SUM(i.TotalAmount - i.ReceivedAmount) AS UnpaidAmount
    FROM dbo.t_invoice i
    WHERE i.SegmentCode = g.SegmentCode AND i.Status IN (N'OPEN', N'PARTIAL')
) r;
GO

PRINT N'01_schema.sql : 完了';
GO
