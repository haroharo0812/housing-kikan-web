/**********************************************************************
 * 住宅総合販売企業 基幹システム
 * 02_master_seed.sql : マスタ初期データ
 *
 * 初期パスワードはいずれも Password1! (PBKDF2-HMAC-SHA256 / 10万回)
 * 運用開始時に必ず変更すること。
 **********************************************************************/

SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

USE [HousingErpDb];
GO

/*--------------------------------------------------------------------
 * 自社情報
 *------------------------------------------------------------------*/
DELETE FROM dbo.m_system_config;
INSERT INTO dbo.m_system_config (CompanyName, CompanyKana, PostalCode, Address, Tel, InvoiceRegNo, FiscalStartMonth)
VALUES (N'サンプル住宅販売株式会社', N'サンプルジュウタクハンバイ', N'160-0023',
        N'東京都新宿区西新宿1-1-1 サンプルビル10F', N'03-1234-5678', N'T1234567890123', 4);
GO

/*--------------------------------------------------------------------
 * 事業セグメント
 *------------------------------------------------------------------*/
INSERT INTO dbo.m_segment (SegmentCode, SegmentName, ShortName, SortOrder) VALUES
 (N'01', N'戸建住宅販売事業',        N'戸建',   1),
 (N'02', N'大型モール開発事業',      N'モール', 2),
 (N'03', N'賃貸事業',                N'賃貸',   3),
 (N'04', N'高齢者施設管理事業',      N'施設',   4),
 (N'05', N'アフター定期メンテナンス事業', N'アフター', 5);
GO

/*--------------------------------------------------------------------
 * 部門
 *------------------------------------------------------------------*/
INSERT INTO dbo.m_department (DepartmentCode, DepartmentName, SegmentCode, SortOrder) VALUES
 (N'1000', N'経営管理本部',       NULL,  10),
 (N'1100', N'経理部',             NULL,  11),
 (N'1200', N'人事総務部',         NULL,  12),
 (N'2000', N'戸建事業本部',       N'01', 20),
 (N'2100', N'戸建営業部',         N'01', 21),
 (N'2200', N'設計施工部',         N'01', 22),
 (N'2300', N'用地仕入部',         N'01', 23),
 (N'3000', N'開発事業本部',       N'02', 30),
 (N'3100', N'モール開発部',       N'02', 31),
 (N'3200', N'リーシング部',       N'02', 32),
 (N'4000', N'賃貸事業部',         N'03', 40),
 (N'4100', N'賃貸管理課',         N'03', 41),
 (N'5000', N'シニア事業部',       N'04', 50),
 (N'5100', N'施設運営課',         N'04', 51),
 (N'6000', N'カスタマーサポート部', N'05', 60),
 (N'6100', N'メンテナンス課',     N'05', 61);
GO

/*--------------------------------------------------------------------
 * 利用者
 *------------------------------------------------------------------*/
INSERT INTO dbo.m_user (LoginId, UserName, UserKana, PasswordHash, DepartmentId, RoleCode, Email, ApprovalLimit)
SELECT N'admin', N'システム管理者', N'システムカンリシャ',
       N'pbkdf2$100000$B8wje+VmXkHmbAEZsUfdeg==$mkewtqU3aoZ6QmM4dlVd7HDKNgOVvR3ljlBxe6Itj5s=',
       d.DepartmentId, N'ADMIN', N'admin@example.co.jp', 999999999
FROM dbo.m_department d WHERE d.DepartmentCode = N'1000';

INSERT INTO dbo.m_user (LoginId, UserName, UserKana, PasswordHash, DepartmentId, RoleCode, Email, ApprovalLimit)
SELECT N'buchou', N'鈴木 一郎', N'スズキ イチロウ',
       N'pbkdf2$100000$OqNBJ+gl6y1EWfhSS+6Oog==$ygeUMIDZAZTm8NqUrvkrlwCG2K/EqTsCYlaGNX4EPeE=',
       d.DepartmentId, N'MANAGER', N'suzuki@example.co.jp', 100000000
FROM dbo.m_department d WHERE d.DepartmentCode = N'2000';

INSERT INTO dbo.m_user (LoginId, UserName, UserKana, PasswordHash, DepartmentId, RoleCode, Email, ApprovalLimit)
SELECT N'kodate', N'田中 健太', N'タナカ ケンタ',
       N'pbkdf2$100000$PprNWe7rMium5LtSthsWaw==$vFyNaTTvRAiBf8eMcjmjh7oPsaVYeDbOUzkB2U2H4tM=',
       d.DepartmentId, N'STAFF', N'tanaka@example.co.jp', 0
FROM dbo.m_department d WHERE d.DepartmentCode = N'2100';

INSERT INTO dbo.m_user (LoginId, UserName, UserKana, PasswordHash, DepartmentId, RoleCode, Email, ApprovalLimit)
SELECT N'mall', N'佐藤 直樹', N'サトウ ナオキ',
       N'pbkdf2$100000$pW2s2xT8NHKkCJhNl27+7g==$AjcFNPsk/xvLU+SBu3jurgPRP43FX4lIqCF0jBPizjg=',
       d.DepartmentId, N'MANAGER', N'sato@example.co.jp', 500000000
FROM dbo.m_department d WHERE d.DepartmentCode = N'3100';

INSERT INTO dbo.m_user (LoginId, UserName, UserKana, PasswordHash, DepartmentId, RoleCode, Email, ApprovalLimit)
SELECT N'chintai', N'山本 美咲', N'ヤマモト ミサキ',
       N'pbkdf2$100000$sZsUChDcOq2FAePdjjcrzw==$kzHmuzJUB7rMS27nvd1rYtmkj9frixTnI8KqsUH/njQ=',
       d.DepartmentId, N'STAFF', N'yamamoto@example.co.jp', 0
FROM dbo.m_department d WHERE d.DepartmentCode = N'4100';

INSERT INTO dbo.m_user (LoginId, UserName, UserKana, PasswordHash, DepartmentId, RoleCode, Email, ApprovalLimit)
SELECT N'kaigo', N'伊藤 洋子', N'イトウ ヨウコ',
       N'pbkdf2$100000$KsMEC+2e8ncyYcCD6sq+uA==$uFct4iqIS0h5rqOXIN07UVK1Ma5vTX9J6YwCiR7EbI4=',
       d.DepartmentId, N'MANAGER', N'ito@example.co.jp', 10000000
FROM dbo.m_department d WHERE d.DepartmentCode = N'5100';

INSERT INTO dbo.m_user (LoginId, UserName, UserKana, PasswordHash, DepartmentId, RoleCode, Email, ApprovalLimit)
SELECT N'after', N'中村 剛', N'ナカムラ ツヨシ',
       N'pbkdf2$100000$OvSEr0AOH1Sucqm08GVHcw==$YDsIpOSZB8IxsrQo0u88FXDRnq3E2AJ25N2m7n+6z34=',
       d.DepartmentId, N'STAFF', N'nakamura@example.co.jp', 0
FROM dbo.m_department d WHERE d.DepartmentCode = N'6100';

INSERT INTO dbo.m_user (LoginId, UserName, UserKana, PasswordHash, DepartmentId, RoleCode, Email, ApprovalLimit)
SELECT N'keiri', N'小林 由美', N'コバヤシ ユミ',
       N'pbkdf2$100000$EfJVN0LCKjXULO92KlMByA==$J/oBU36nP/rSNq1kYVgkbVFCJy4oWuOY+hRyrsN6taU=',
       d.DepartmentId, N'STAFF', N'kobayashi@example.co.jp', 0
FROM dbo.m_department d WHERE d.DepartmentCode = N'1100';
GO

/*--------------------------------------------------------------------
 * 機能 (メニュー) と ロール別権限
 *------------------------------------------------------------------*/
INSERT INTO dbo.m_feature (FeatureCode, FeatureName, SegmentCode, SortOrder) VALUES
 (N'DASHBOARD',      N'ダッシュボード',         NULL,  1),
 (N'APPROVAL',       N'承認一覧',               NULL,  2),
 -- 戸建
 (N'LAND',           N'用地仕入',               N'01', 11),
 (N'SUBDIVISION',    N'分譲地',                 N'01', 12),
 (N'LOT',            N'住宅物件 (区画)',        N'01', 13),
 (N'LEAD',           N'見込客・商談',           N'01', 14),
 (N'SALES_CONTRACT', N'売買契約',               N'01', 15),
 (N'CONSTRUCTION',   N'工事進捗',               N'01', 16),
 (N'BUDGET',         N'実行予算',               N'01', 17),
 (N'PURCHASE',       N'発注',                   N'01', 18),
 (N'HANDOVER',       N'引渡し',                 N'01', 19),
 -- モール
 (N'DEV_PROJECT',    N'開発プロジェクト',       N'02', 21),
 (N'DEV_FUNDING',    N'資金調達',               N'02', 22),
 (N'MALL',           N'モール・区画',           N'02', 23),
 (N'TENANT',         N'テナント契約',           N'02', 24),
 (N'TENANT_SALES',   N'テナント売上・歩合賃料', N'02', 25),
 -- 賃貸
 (N'BUILDING',       N'賃貸物件・部屋',         N'03', 31),
 (N'RENTAL_APP',     N'入居申込・審査',         N'03', 32),
 (N'LEASE',          N'賃貸借契約',             N'03', 33),
 (N'LEASE_BILLING',  N'月次賃料請求',           N'03', 34),
 (N'TERMINATION',    N'解約・敷金精算',         N'03', 35),
 -- 高齢者施設
 (N'FACILITY',       N'施設・居室',             N'04', 41),
 (N'RESIDENT',       N'入居者',                 N'04', 42),
 (N'CARE_CONTRACT',  N'入居契約',               N'04', 43),
 (N'CARE_USAGE',     N'介護サービス利用',       N'04', 44),
 (N'CARE_BILLING',   N'施設月次請求',           N'04', 45),
 (N'SHIFT',          N'職員シフト',             N'04', 46),
 -- アフター
 (N'PROPERTY',       N'引渡し物件台帳',         N'05', 51),
 (N'WARRANTY',       N'保証',                   N'05', 52),
 (N'INSPECTION',     N'定期点検',               N'05', 53),
 (N'DEFECT',         N'不具合受付',             N'05', 54),
 (N'REPAIR',         N'補修工事',               N'05', 55),
 -- 会計・共通
 (N'INVOICE',        N'請求一覧',               NULL, 61),
 (N'RECEIPT',        N'入金・消込',             NULL, 62),
 (N'PAYABLE',        N'支払管理',               NULL, 63),
 (N'JOURNAL',        N'仕訳',                   NULL, 64),
 (N'REPORT',         N'帳票・分析',             NULL, 65),
 -- マスタ
 (N'M_PARTNER',      N'取引先マスタ',           NULL, 71),
 (N'M_ITEM',         N'商品マスタ',             NULL, 72),
 (N'M_USER',         N'利用者マスタ',           NULL, 73),
 (N'M_DEPARTMENT',   N'部門マスタ',             NULL, 74),
 (N'M_ACCOUNT',      N'勘定科目マスタ',         NULL, 75),
 (N'AUDIT',          N'監査ログ',               NULL, 76);
GO

/* ADMIN : すべて閲覧・編集可 */
INSERT INTO dbo.m_role_feature (RoleCode, FeatureCode, CanView, CanEdit)
SELECT N'ADMIN', FeatureCode, 1, 1 FROM dbo.m_feature;

/* MANAGER : マスタ (利用者・部門・勘定科目) 以外は編集可 */
INSERT INTO dbo.m_role_feature (RoleCode, FeatureCode, CanView, CanEdit)
SELECT N'MANAGER', FeatureCode, 1,
       CASE WHEN FeatureCode IN (N'M_USER', N'M_DEPARTMENT', N'M_ACCOUNT', N'AUDIT') THEN 0 ELSE 1 END
FROM dbo.m_feature;

/* STAFF : 業務は編集可。会計と監査は閲覧のみ */
INSERT INTO dbo.m_role_feature (RoleCode, FeatureCode, CanView, CanEdit)
SELECT N'STAFF', FeatureCode, 1,
       CASE WHEN FeatureCode IN (N'M_USER', N'M_DEPARTMENT', N'M_ACCOUNT', N'AUDIT', N'JOURNAL') THEN 0 ELSE 1 END
FROM dbo.m_feature;

/* VIEWER : すべて閲覧のみ */
INSERT INTO dbo.m_role_feature (RoleCode, FeatureCode, CanView, CanEdit)
SELECT N'VIEWER', FeatureCode, 1, 0 FROM dbo.m_feature;
GO

/*--------------------------------------------------------------------
 * 税区分
 *------------------------------------------------------------------*/
INSERT INTO dbo.m_tax_class (TaxClassCode, TaxClassName, TaxRate, IsReduced, IsNonTaxable) VALUES
 (N'T10',  N'課税 10%',        0.100, 0, 0),
 (N'T08',  N'軽減税率 8%',     0.080, 1, 0),
 (N'T00',  N'不課税',          0.000, 0, 0),
 (N'TFREE',N'非課税 (住宅家賃)', 0.000, 0, 1),
 (N'TEXP', N'非課税 (土地譲渡)', 0.000, 0, 1);
GO

/*--------------------------------------------------------------------
 * 勘定科目
 *------------------------------------------------------------------*/
INSERT INTO dbo.m_account (AccountCode, AccountName, AccountType, DebitCredit) VALUES
 (N'1110', N'現金',                 N'ASSET',     N'D'),
 (N'1120', N'普通預金',             N'ASSET',     N'D'),
 (N'1130', N'売掛金',               N'ASSET',     N'D'),
 (N'1140', N'未収入金',             N'ASSET',     N'D'),
 (N'1210', N'販売用土地',           N'ASSET',     N'D'),
 (N'1220', N'未成工事支出金',       N'ASSET',     N'D'),
 (N'1230', N'販売用建物',           N'ASSET',     N'D'),
 (N'1310', N'建物',                 N'ASSET',     N'D'),
 (N'1320', N'土地',                 N'ASSET',     N'D'),
 (N'1410', N'仮払消費税',           N'ASSET',     N'D'),
 (N'2110', N'買掛金',               N'LIABILITY', N'C'),
 (N'2120', N'未払金',               N'LIABILITY', N'C'),
 (N'2130', N'前受金',               N'LIABILITY', N'C'),
 (N'2140', N'預り敷金・保証金',     N'LIABILITY', N'C'),
 (N'2210', N'長期借入金',           N'LIABILITY', N'C'),
 (N'2410', N'仮受消費税',           N'LIABILITY', N'C'),
 (N'3110', N'資本金',               N'EQUITY',    N'C'),
 (N'4110', N'不動産売上高',         N'REVENUE',   N'C'),
 (N'4120', N'完成工事高',           N'REVENUE',   N'C'),
 (N'4130', N'賃貸収入',             N'REVENUE',   N'C'),
 (N'4140', N'共益費収入',           N'REVENUE',   N'C'),
 (N'4150', N'テナント賃料収入',     N'REVENUE',   N'C'),
 (N'4160', N'施設利用料収入',       N'REVENUE',   N'C'),
 (N'4170', N'介護サービス収入',     N'REVENUE',   N'C'),
 (N'4180', N'メンテナンス収入',     N'REVENUE',   N'C'),
 (N'5110', N'不動産売上原価',       N'EXPENSE',   N'D'),
 (N'5120', N'完成工事原価',         N'EXPENSE',   N'D'),
 (N'5130', N'外注費',               N'EXPENSE',   N'D'),
 (N'5140', N'材料費',               N'EXPENSE',   N'D'),
 (N'5150', N'労務費',               N'EXPENSE',   N'D'),
 (N'5160', N'賃貸原価',             N'EXPENSE',   N'D'),
 (N'5170', N'施設運営原価',         N'EXPENSE',   N'D'),
 (N'6110', N'給料手当',             N'EXPENSE',   N'D'),
 (N'6120', N'広告宣伝費',           N'EXPENSE',   N'D'),
 (N'6130', N'支払手数料',           N'EXPENSE',   N'D'),
 (N'6140', N'修繕費',               N'EXPENSE',   N'D'),
 (N'6150', N'租税公課',             N'EXPENSE',   N'D'),
 (N'7110', N'支払利息',             N'EXPENSE',   N'D');
GO

/*--------------------------------------------------------------------
 * 商品・サービス
 *------------------------------------------------------------------*/
INSERT INTO dbo.m_item (ItemCode, ItemName, ItemCategory, SegmentCode, UnitName, UnitPrice, TaxClassId, AccountId)
SELECT v.ItemCode, v.ItemName, v.ItemCategory, v.SegmentCode, v.UnitName, v.UnitPrice,
       (SELECT TaxClassId FROM dbo.m_tax_class WHERE TaxClassCode = v.TaxCode),
       (SELECT AccountId   FROM dbo.m_account   WHERE AccountCode  = v.AccountCode)
FROM (VALUES
 -- 住宅商品 (プラン)
 (N'H-STD-30',  N'標準プラン 30坪 (4LDK)',        N'HOUSE',  N'01', N'棟', 21000000.00, N'T10',  N'4120'),
 (N'H-STD-35',  N'標準プラン 35坪 (4LDK)',        N'HOUSE',  N'01', N'棟', 24500000.00, N'T10',  N'4120'),
 (N'H-PRM-40',  N'プレミアムプラン 40坪 (5LDK)',  N'HOUSE',  N'01', N'棟', 32000000.00, N'T10',  N'4120'),
 (N'H-ZEH-33',  N'ZEH仕様プラン 33坪',            N'HOUSE',  N'01', N'棟', 27800000.00, N'T10',  N'4120'),
 (N'LAND-SALE', N'土地代金',                      N'LAND',   N'01', N'式',        0.00, N'TEXP', N'4110'),
 -- オプション
 (N'OP-SOLAR',  N'太陽光発電システム 5kW',        N'OPTION', N'01', N'式',  1450000.00, N'T10',  N'4120'),
 (N'OP-FLOOR',  N'床暖房 (LDK)',                  N'OPTION', N'01', N'式',   580000.00, N'T10',  N'4120'),
 (N'OP-KITCHEN',N'システムキッチン グレードアップ', N'OPTION', N'01', N'式',  420000.00, N'T10',  N'4120'),
 (N'OP-CARPORT',N'カーポート 2台用',              N'OPTION', N'01', N'式',   380000.00, N'T10',  N'4120'),
 (N'OP-EXT',    N'外構工事一式',                  N'OPTION', N'01', N'式',  1200000.00, N'T10',  N'4120'),
 -- モール
 (N'MALL-RENT', N'テナント固定賃料',              N'RENT',   N'02', N'月',        0.00, N'T10',  N'4150'),
 (N'MALL-PCT',  N'テナント歩合賃料',              N'RENT',   N'02', N'月',        0.00, N'T10',  N'4150'),
 (N'MALL-CF',   N'共益費 (テナント)',             N'FEE',    N'02', N'月',        0.00, N'T10',  N'4140'),
 (N'MALL-PARK', N'駐車場使用料 (テナント)',       N'FEE',    N'02', N'月',        0.00, N'T10',  N'4140'),
 -- 賃貸
 (N'RENT-HOME', N'賃料 (住宅)',                   N'RENT',   N'03', N'月',        0.00, N'TFREE',N'4130'),
 (N'RENT-CF',   N'共益費',                        N'FEE',    N'03', N'月',        0.00, N'TFREE',N'4140'),
 (N'RENT-PARK', N'駐車場使用料',                  N'FEE',    N'03', N'月',        0.00, N'T10',  N'4140'),
 (N'RENT-RENEW',N'更新料',                        N'FEE',    N'03', N'式',        0.00, N'TFREE',N'4130'),
 (N'RENT-REST', N'原状回復費',                    N'FEE',    N'03', N'式',        0.00, N'T10',  N'6140'),
 -- 高齢者施設
 (N'CARE-RENT', N'居室家賃',                      N'RENT',   N'04', N'月',        0.00, N'TFREE',N'4160'),
 (N'CARE-CF',   N'管理費',                        N'FEE',    N'04', N'月',        0.00, N'T10',  N'4160'),
 (N'CARE-MEAL', N'食費',                          N'FEE',    N'04', N'月',        0.00, N'T08',  N'4160'),
 (N'CARE-SVC',  N'介護サービス自己負担額',        N'CARE',   N'04', N'月',        0.00, N'T00',  N'4170'),
 (N'CARE-ENT',  N'入居一時金',                    N'FEE',    N'04', N'式',        0.00, N'T00',  N'4160'),
 -- アフター
 (N'AF-INSP',   N'定期点検費用',                  N'REPAIR', N'05', N'回',    16500.00, N'T10',  N'4180'),
 (N'AF-REPAIR', N'補修工事',                      N'REPAIR', N'05', N'式',        0.00, N'T10',  N'4180'),
 (N'AF-PLAN',   N'住まいの定期メンテナンス契約',  N'REPAIR', N'05', N'年',    38000.00, N'T10',  N'4180'),
 (N'AF-PARTS',  N'部材・設備交換',                N'REPAIR', N'05', N'式',        0.00, N'T10',  N'4180')
) AS v(ItemCode, ItemName, ItemCategory, SegmentCode, UnitName, UnitPrice, TaxCode, AccountCode);
GO

/*--------------------------------------------------------------------
 * 承認ルート
 *
 * 金額帯に応じて、部門長 (MANAGER) → 役員 (ADMIN) の順に回す。
 *------------------------------------------------------------------*/
INSERT INTO dbo.m_approval_rule (TargetType, SegmentCode, AmountFrom, AmountTo, StepNo, ApproverRole, StepName) VALUES
 -- 売買契約
 (N'CONTRACT', N'01',          0,  30000000, 1, N'MANAGER', N'部門長承認'),
 (N'CONTRACT', N'01',   30000000,      NULL, 1, N'MANAGER', N'部門長承認'),
 (N'CONTRACT', N'01',   30000000,      NULL, 2, N'ADMIN',   N'役員承認'),
 -- 発注
 (N'PURCHASE', NULL,           0,   3000000, 1, N'MANAGER', N'部門長承認'),
 (N'PURCHASE', NULL,     3000000,      NULL, 1, N'MANAGER', N'部門長承認'),
 (N'PURCHASE', NULL,     3000000,      NULL, 2, N'ADMIN',   N'役員承認'),
 -- 実行予算
 (N'BUDGET',   NULL,           0,      NULL, 1, N'MANAGER', N'部門長承認'),
 -- 開発プロジェクト (金額が大きいので常に 2 段階)
 (N'DEVELOP',  N'02',          0,      NULL, 1, N'MANAGER', N'事業部長承認'),
 (N'DEVELOP',  N'02',          0,      NULL, 2, N'ADMIN',   N'取締役会決議'),
 -- テナント契約
 (N'TENANT',   N'02',          0,      NULL, 1, N'MANAGER', N'リーシング部長承認'),
 -- 賃貸借契約
 (N'LEASE',    N'03',          0,      NULL, 1, N'MANAGER', N'賃貸事業部長承認'),
 -- 施設入居契約
 (N'CARE',     N'04',          0,      NULL, 1, N'MANAGER', N'施設長承認'),
 -- 補修工事 (有償・高額のみ 2 段階)
 (N'REPAIR',   N'05',          0,    500000, 1, N'MANAGER', N'課長承認'),
 (N'REPAIR',   N'05',     500000,      NULL, 1, N'MANAGER', N'課長承認'),
 (N'REPAIR',   N'05',     500000,      NULL, 2, N'ADMIN',   N'部長承認');
GO

/*--------------------------------------------------------------------
 * 保証種別 (⑤)
 *
 * 住宅の品質確保の促進等に関する法律 (品確法) の 10 年保証を含む、
 * 一般的な住宅事業者の保証体系を初期値として登録する。
 *------------------------------------------------------------------*/
INSERT INTO dbo.m_warranty_type (WarrantyCode, WarrantyName, WarrantyMonths, IsStatutory, Remarks) VALUES
 (N'W-STRUCT', N'構造耐力上主要な部分',       120, 1, N'品確法に基づく10年保証'),
 (N'W-RAIN',   N'雨水の浸入を防止する部分',   120, 1, N'品確法に基づく10年保証'),
 (N'W-EQUIP',  N'住宅設備機器',                24, 0, N'メーカー保証に準拠'),
 (N'W-TERMITE',N'防蟻 (シロアリ)',             60, 0, N'防蟻処理の保証'),
 (N'W-FINISH', N'内装仕上げ・建具',            24, 0, N'経年変化・通常損耗は対象外'),
 (N'W-EXT',    N'外装塗装',                    60, 0, N'');
GO

/*--------------------------------------------------------------------
 * 定期点検の計画 (⑤)
 *------------------------------------------------------------------*/
INSERT INTO dbo.m_inspection_plan (PlanCode, PlanName, ElapsedMonths, IsFree, StandardFee, SortOrder) VALUES
 (N'INS-03M', N'3か月点検',   3, 1,     0.00, 1),
 (N'INS-06M', N'6か月点検',   6, 1,     0.00, 2),
 (N'INS-01Y', N'1年点検',    12, 1,     0.00, 3),
 (N'INS-02Y', N'2年点検',    24, 1,     0.00, 4),
 (N'INS-05Y', N'5年点検',    60, 1,     0.00, 5),
 (N'INS-10Y', N'10年点検',  120, 0, 16500.00, 6);
GO

/*--------------------------------------------------------------------
 * 介護サービス品目 (④)
 *
 * 単位数は制度上の目安であり、実際の請求では地域区分・加算により変動する。
 *------------------------------------------------------------------*/
INSERT INTO dbo.m_care_service (ServiceCode, ServiceName, ServiceType, UnitPoint, UnitPrice, UnitName) VALUES
 (N'CS-BATH',   N'入浴介助',             N'INSURED',  50,     0.00, N'回'),
 (N'CS-MEAL',   N'食事介助',             N'INSURED',  30,     0.00, N'回'),
 (N'CS-EXCRE',  N'排泄介助',             N'INSURED',  25,     0.00, N'回'),
 (N'CS-FUNC',   N'機能訓練',             N'INSURED',  60,     0.00, N'回'),
 (N'CS-NURSE',  N'看護師による健康管理', N'INSURED',  40,     0.00, N'回'),
 (N'CS-NIGHT',  N'夜間見守り',           N'INSURED',  20,     0.00, N'泊'),
 (N'CS-LAUND',  N'洗濯サービス (自費)',  N'PRIVATE',   0,  1100.00, N'回'),
 (N'CS-ESCORT', N'通院同行 (自費)',      N'PRIVATE',   0,  3300.00, N'回'),
 (N'CS-HAIR',   N'訪問理美容 (自費)',    N'PRIVATE',   0,  3850.00, N'回'),
 (N'CS-SHOP',   N'買い物代行 (自費)',    N'PRIVATE',   0,   880.00, N'回');
GO

PRINT N'02_master_seed.sql : 完了';
GO
