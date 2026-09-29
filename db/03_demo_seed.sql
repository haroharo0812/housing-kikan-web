/**********************************************************************
 * 住宅総合販売企業 基幹システム
 * 03_demo_seed.sql : デモ業務データ
 *
 * 5 事業それぞれについて、画面で一通りの流れを確認できる分量を投入する。
 * 日付は実行日 (@today) を基準に相対で作るため、いつ流しても「現在進行中」
 * のデータになる。
 **********************************************************************/

SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

USE [HousingErpDb];
GO

/* 二重投入を避けるため、業務データだけを消す (マスタは残す) */
DELETE FROM dbo.t_payment_detail;
DELETE FROM dbo.t_payment;
DELETE FROM dbo.t_cost_actual;
DELETE FROM dbo.t_payable;
DELETE FROM dbo.t_purchase_order_line;
DELETE FROM dbo.t_purchase_order;
DELETE FROM dbo.t_budget_line;
DELETE FROM dbo.t_budget;
DELETE FROM dbo.t_receipt_detail;
DELETE FROM dbo.t_receipt;
DELETE FROM dbo.t_repair_order;
DELETE FROM dbo.t_defect;
DELETE FROM dbo.t_inspection_item;
DELETE FROM dbo.t_inspection;
DELETE FROM dbo.t_warranty;
DELETE FROM dbo.t_delivered_property;
DELETE FROM dbo.t_care_usage;
DELETE FROM dbo.t_staff_shift;
DELETE FROM dbo.t_care_contract;
DELETE FROM dbo.t_resident;
DELETE FROM dbo.t_lease_termination;
DELETE FROM dbo.t_lease_billing;
DELETE FROM dbo.t_lease_contract;
DELETE FROM dbo.t_rental_application;
DELETE FROM dbo.t_tenant_sales;
DELETE FROM dbo.t_tenant_contract;
DELETE FROM dbo.t_dev_funding;
DELETE FROM dbo.t_dev_phase;
DELETE FROM dbo.t_invoice_line;
DELETE FROM dbo.t_invoice;
DELETE FROM dbo.t_journal_line;
DELETE FROM dbo.t_journal;
DELETE FROM dbo.t_handover;
DELETE FROM dbo.t_contract_schedule;
DELETE FROM dbo.t_sales_contract;
DELETE FROM dbo.t_construction_progress;
DELETE FROM dbo.t_construction;
DELETE FROM dbo.t_visit_log;
DELETE FROM dbo.t_lead;
DELETE FROM dbo.t_house_lot;
DELETE FROM dbo.t_land_acquisition;
DELETE FROM dbo.m_care_room;
DELETE FROM dbo.m_care_facility;
DELETE FROM dbo.m_rental_room;
DELETE FROM dbo.m_rental_building;
DELETE FROM dbo.m_mall_unit;
DELETE FROM dbo.m_mall;
DELETE FROM dbo.t_dev_project;
DELETE FROM dbo.m_subdivision;
DELETE FROM dbo.t_approval_history;
DELETE FROM dbo.t_approval_task;
DELETE FROM dbo.t_audit_log;
DELETE FROM dbo.m_partner;
DELETE FROM dbo.t_number_sequence;
GO

/*====================================================================
 * 取引先
 *==================================================================*/
INSERT INTO dbo.m_partner (PartnerCode, PartnerName, PartnerKana, PartnerType, IsIndividual, PostalCode, Address, Tel, ContactName, ClosingDay, PaymentMonths, PaymentDay) VALUES
 -- 顧客 (戸建購入者・入居者)
 (N'C0001', N'青木 誠',       N'アオキ マコト',     N'CUSTOMER', 1, N'190-0012', N'東京都立川市曙町2-3-4',        N'042-111-2222', NULL, 31, 1, 31),
 (N'C0002', N'石川 裕子',     N'イシカワ ユウコ',   N'CUSTOMER', 1, N'193-0832', N'東京都八王子市散田町1-2-3',    N'042-222-3333', NULL, 31, 1, 31),
 (N'C0003', N'上田 和彦',     N'ウエダ カズヒコ',   N'CUSTOMER', 1, N'350-1123', N'埼玉県川越市脇田本町5-6',      N'049-333-4444', NULL, 31, 1, 31),
 (N'C0004', N'遠藤 真理',     N'エンドウ マリ',     N'CUSTOMER', 1, N'270-0034', N'千葉県松戸市新松戸3-1',        N'047-444-5555', NULL, 31, 1, 31),
 (N'C0005', N'大野 隆',       N'オオノ タカシ',     N'CUSTOMER', 1, N'220-0011', N'神奈川県横浜市西区高島2-2-2',  N'045-555-6666', NULL, 31, 1, 31),
 (N'C0006', N'加藤 静香',     N'カトウ シズカ',     N'CUSTOMER', 1, N'190-0022', N'東京都立川市錦町1-4-5',        N'042-666-7777', NULL, 31, 1, 31),
 (N'C0007', N'木村 亮',       N'キムラ リョウ',     N'CUSTOMER', 1, N'359-1123', N'埼玉県所沢市日吉町3-3',        N'04-2777-8888', NULL, 31, 1, 31),
 (N'C0008', N'桑原 直美',     N'クワバラ ナオミ',   N'CUSTOMER', 1, N'206-0025', N'東京都多摩市永山1-1-1',        N'042-888-9999', NULL, 31, 1, 31),
 (N'C0009', N'小池 洋平',     N'コイケ ヨウヘイ',   N'CUSTOMER', 1, N'252-0231', N'神奈川県相模原市中央区相模原4-4', N'042-999-0000', NULL, 31, 1, 31),
 (N'C0010', N'斉藤 麻衣',     N'サイトウ マイ',     N'CUSTOMER', 1, N'330-0854', N'埼玉県さいたま市大宮区桜木町2-2', N'048-100-1111', NULL, 31, 1, 31),
 (N'C0011', N'柴田 聡',       N'シバタ サトシ',     N'CUSTOMER', 1, N'186-0002', N'東京都国立市東1-5-5',          N'042-101-2222', NULL, 31, 1, 31),
 (N'C0012', N'杉本 千夏',     N'スギモト チナツ',   N'CUSTOMER', 1, N'183-0055', N'東京都府中市府中町1-2',        N'042-102-3333', NULL, 31, 1, 31),
 (N'C0013', N'高木 信二',     N'タカギ シンジ',     N'CUSTOMER', 1, N'272-0021', N'千葉県市川市八幡3-3-3',        N'047-103-4444', NULL, 31, 1, 31),
 (N'C0014', N'谷口 恵',       N'タニグチ メグミ',   N'CUSTOMER', 1, N'243-0018', N'神奈川県厚木市中町2-2-2',      N'046-104-5555', NULL, 31, 1, 31),
 (N'C0015', N'中島 博之',     N'ナカジマ ヒロユキ', N'CUSTOMER', 1, N'116-0013', N'東京都荒川区西日暮里5-5',      N'03-3105-6666', NULL, 31, 1, 31),
 (N'C0016', N'西村 あゆみ',   N'ニシムラ アユミ',   N'CUSTOMER', 1, N'171-0022', N'東京都豊島区南池袋1-1-1',      N'03-3106-7777', NULL, 31, 1, 31),
 (N'C0017', N'野口 剛志',     N'ノグチ ツヨシ',     N'CUSTOMER', 1, N'160-0022', N'東京都新宿区新宿3-3-3',        N'03-3107-8888', NULL, 31, 1, 31),
 (N'C0018', N'萩原 久美子',   N'ハギワラ クミコ',   N'CUSTOMER', 1, N'150-0002', N'東京都渋谷区渋谷2-2-2',        N'03-3108-9999', NULL, 31, 1, 31),
 (N'C0019', N'平田 修',       N'ヒラタ オサム',     N'CUSTOMER', 1, N'231-0045', N'神奈川県横浜市中区伊勢佐木町1-1', N'045-109-0000', NULL, 31, 1, 31),
 (N'C0020', N'藤井 里奈',     N'フジイ リナ',       N'CUSTOMER', 1, N'270-2261', N'千葉県松戸市常盤平2-2',        N'047-110-1111', NULL, 31, 1, 31),
 (N'C0021', N'本田 正',       N'ホンダ タダシ',     N'CUSTOMER', 1, N'190-0002', N'東京都立川市幸町3-1',          N'042-111-3333', NULL, 31, 1, 31),
 (N'C0022', N'松井 千恵',     N'マツイ チエ',       N'CUSTOMER', 1, N'190-0003', N'東京都立川市栄町2-4',          N'042-112-4444', NULL, 31, 1, 31),
 (N'C0023', N'三浦 健一',     N'ミウラ ケンイチ',   N'CUSTOMER', 1, N'190-0004', N'東京都立川市柏町1-8',          N'042-113-5555', NULL, 31, 1, 31),
 (N'C0024', N'森田 陽子',     N'モリタ ヨウコ',     N'CUSTOMER', 1, N'190-0005', N'東京都立川市砂川町5-2',        N'042-114-6666', NULL, 31, 1, 31),
 (N'C0025', N'山下 大輔',     N'ヤマシタ ダイスケ', N'CUSTOMER', 1, N'190-0011', N'東京都立川市高松町2-9',        N'042-115-7777', NULL, 31, 1, 31),
 -- 仕入先・協力業者
 (N'S0001', N'関東建設工業株式会社',   N'カントウケンセツコウギョウ', N'SUBCON',   0, N'160-0023', N'東京都新宿区西新宿6-1-1', N'03-3200-1111', N'工事部 大塚', 20, 1, 31),
 (N'S0002', N'東和基礎工事株式会社',   N'トウワキソコウジ',         N'SUBCON',   0, N'190-0013', N'東京都立川市富士見町1-2-3', N'042-200-2222', N'営業部 川口', 20, 1, 31),
 (N'S0003', N'さくら内装株式会社',     N'サクラナイソウ',           N'SUBCON',   0, N'350-1124', N'埼玉県川越市新宿町3-4',    N'049-200-3333', N'工務 田村', 20, 1, 31),
 (N'S0004', N'明和設備工業株式会社',   N'メイワセツビコウギョウ',   N'SUBCON',   0, N'270-0035', N'千葉県松戸市新松戸5-6',    N'047-200-4444', N'設備課 佐々木', 20, 1, 31),
 (N'S0005', N'グリーン外構株式会社',   N'グリーンガイコウ',         N'SUBCON',   0, N'252-0232', N'神奈川県相模原市中央区矢部2-1', N'042-200-5555', N'工事 井上', 20, 1, 31),
 (N'S0006', N'日本住宅資材株式会社',   N'ニホンジュウタクシザイ',   N'SUPPLIER', 0, N'135-0064', N'東京都江東区青海2-4-5',    N'03-3200-6666', N'第一営業部 村田', 31, 1, 31),
 (N'S0007', N'東京キッチンシステム株式会社', N'トウキョウキッチンシステム', N'SUPPLIER', 0, N'108-0075', N'東京都港区港南3-1-1', N'03-3200-7777', N'営業 小野', 31, 1, 31),
 (N'S0008', N'ソーラーテック株式会社', N'ソーラーテック',           N'SUPPLIER', 0, N'141-0032', N'東京都品川区大崎1-9',      N'03-3200-8888', N'販売課 林', 31, 1, 31),
 (N'S0009', N'あすなろメンテナンス株式会社', N'アスナロメンテナンス', N'SUBCON',   0, N'190-0014', N'東京都立川市緑町4-5',      N'042-200-9999', N'サービス課 宮本', 20, 1, 31),
 (N'S0010', N'大成設計事務所',         N'タイセイセッケイジムショ', N'SUBCON',   0, N'102-0083', N'東京都千代田区麹町2-2',    N'03-3201-0000', N'設計 高田', 31, 1, 31),
 (N'S0011', N'丸の内不動産鑑定株式会社', N'マルノウチフドウサンカンテイ',       N'SUPPLIER', 0, N'100-0005', N'東京都千代田区丸の内1-1',  N'03-3201-1111', N'鑑定 石井', 31, 1, 31),
 (N'S0012', N'常磐土地開発株式会社',   N'トキワトチカイハツ',       N'SUPPLIER', 0, N'310-0021', N'茨城県水戸市南町2-3',      N'029-200-1212', N'用地部 藤田', 31, 1, 31),
 -- テナント
 (N'T0001', N'株式会社ライフマート',   N'ライフマート',   N'TENANT', 0, N'104-0061', N'東京都中央区銀座4-1-1', N'03-3300-1111', N'店舗開発部 桑田', 31, 1, 31),
 (N'T0002', N'ファッションプラザ株式会社', N'ファッションプラザ', N'TENANT', 0, N'150-0001', N'東京都渋谷区神宮前1-1', N'03-3300-2222', N'営業本部 渡辺', 31, 1, 31),
 (N'T0003', N'株式会社カフェ・ド・シエル', N'カフェドシエル', N'TENANT', 0, N'106-0032', N'東京都港区六本木6-6', N'03-3300-3333', N'管理部 岡田', 31, 1, 31),
 (N'T0004', N'メガシネマ興行株式会社', N'メガシネマコウギョウ', N'TENANT', 0, N'160-0021', N'東京都新宿区歌舞伎町1-1', N'03-3300-4444', N'施設部 内田', 31, 1, 31),
 (N'T0005', N'スポーツクラブNEXT株式会社', N'スポーツクラブネクスト', N'TENANT', 0, N'171-0021', N'東京都豊島区西池袋1-5', N'03-3300-5555', N'店舗運営 原', 31, 1, 31),
 (N'T0006', N'株式会社ブックスひかり', N'ブックスヒカリ', N'TENANT', 0, N'113-0033', N'東京都文京区本郷3-3', N'03-3300-6666', N'開発課 松本', 31, 1, 31),
 (N'T0007', N'ドラッグひまわり株式会社', N'ドラッグヒマワリ', N'TENANT', 0, N'330-0063', N'埼玉県さいたま市浦和区高砂2-2', N'048-300-7777', N'店舗開発 竹内', 31, 1, 31),
 (N'T0008', N'株式会社キッズランド',   N'キッズランド',   N'TENANT', 0, N'220-0012', N'神奈川県横浜市西区みなとみらい3-3', N'045-300-8888', N'運営部 白石', 31, 1, 31),
 -- 金融機関・保証会社
 (N'B0001', N'さくら中央銀行',         N'サクラチュウオウギンコウ', N'BANK', 0, N'100-0006', N'東京都千代田区有楽町1-1', N'03-3400-1111', N'法人営業部 小川', 31, 1, 31),
 (N'B0002', N'みらい信用金庫',         N'ミライシンヨウキンコ',     N'BANK', 0, N'190-0012', N'東京都立川市曙町1-1',     N'042-400-2222', N'融資課 近藤', 31, 1, 31),
 (N'B0003', N'日本政策投資銀行 (デモ)', N'ニホンセイサクトウシギンコウ', N'BANK', 0, N'100-0004', N'東京都千代田区大手町1-1', N'03-3400-3333', N'法人部 沢田', 31, 1, 31),
 (N'B0004', N'全国賃貸保証株式会社',   N'ゼンコクチンタイホショウ', N'SUPPLIER', 0, N'150-0043', N'東京都渋谷区道玄坂1-1', N'03-3400-4444', N'審査部 吉田', 31, 1, 31),
 -- オーナー (サブリース)
 (N'O0001', N'立川不動産管理株式会社', N'タチカワフドウサンカンリ', N'OWNER', 0, N'190-0023', N'東京都立川市柴崎町2-1', N'042-500-1111', N'管理部 荒井', 31, 1, 31),
 (N'O0002', N'久保 義男',             N'クボ ヨシオ',             N'OWNER', 1, N'190-0031', N'東京都立川市砂川町1-1', N'042-500-2222', NULL, 31, 1, 31);
GO

/*====================================================================
 * ① 戸建住宅販売事業
 *==================================================================*/
DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);

/* 分譲地 */
INSERT INTO dbo.m_subdivision (SubdivisionCode, SubdivisionName, Prefecture, Address, TotalLots, SalesStartDate, Status, DepartmentId, Remarks)
SELECT N'SD001', N'グランステージ立川曙', N'東京都', N'東京都立川市曙町3丁目', 8,
       DATEADD(MONTH, -8, @today), N'SELLING',
       (SELECT DepartmentId FROM dbo.m_department WHERE DepartmentCode = N'2100'),
       N'立川駅徒歩12分。全8区画の分譲地。'
UNION ALL SELECT N'SD002', N'サンライズヒルズ所沢', N'埼玉県', N'埼玉県所沢市日吉町5丁目', 6,
       DATEADD(MONTH, -3, @today), N'SELLING',
       (SELECT DepartmentId FROM dbo.m_department WHERE DepartmentCode = N'2100'),
       N'所沢駅徒歩15分。全6区画。'
UNION ALL SELECT N'SD003', N'パークサイド川越', N'埼玉県', N'埼玉県川越市脇田本町8丁目', 5,
       DATEADD(MONTH, 2, @today), N'PLAN',
       (SELECT DepartmentId FROM dbo.m_department WHERE DepartmentCode = N'2100'),
       N'仕入完了。造成工事中。';

/* 用地仕入 */
INSERT INTO dbo.t_land_acquisition (LandNo, SubdivisionId, LandName, Address, LandArea, SellerPartnerId, ContractDate, SettlementDate, LandPrice, BrokerFee, OtherCost, Status, Remarks, CreatedBy)
SELECT N'LND-2026-001',
       (SELECT SubdivisionId FROM dbo.m_subdivision WHERE SubdivisionCode = N'SD001'),
       N'立川市曙町3丁目 一団の土地', N'東京都立川市曙町3-15', 1240.50,
       (SELECT PartnerId FROM dbo.m_partner WHERE PartnerCode = N'S0012'),
       DATEADD(MONTH, -14, @today), DATEADD(MONTH, -13, @today),
       356000000, 10680000, 4200000, N'SETTLED', N'8区画に分割。造成完了。',
       (SELECT UserId FROM dbo.m_user WHERE LoginId = N'buchou')
UNION ALL SELECT N'LND-2026-002',
       (SELECT SubdivisionId FROM dbo.m_subdivision WHERE SubdivisionCode = N'SD002'),
       N'所沢市日吉町5丁目 宅地', N'埼玉県所沢市日吉町5-8', 812.30,
       (SELECT PartnerId FROM dbo.m_partner WHERE PartnerCode = N'S0012'),
       DATEADD(MONTH, -9, @today), DATEADD(MONTH, -8, @today),
       172000000, 5160000, 2800000, N'SETTLED', N'6区画。上水道引込済。',
       (SELECT UserId FROM dbo.m_user WHERE LoginId = N'buchou')
UNION ALL SELECT N'LND-2026-003',
       (SELECT SubdivisionId FROM dbo.m_subdivision WHERE SubdivisionCode = N'SD003'),
       N'川越市脇田本町8丁目 農地転用地', N'埼玉県川越市脇田本町8-2', 690.00,
       (SELECT PartnerId FROM dbo.m_partner WHERE PartnerCode = N'S0012'),
       DATEADD(MONTH, -2, @today), NULL,
       128000000, 3840000, 5600000, N'CONTRACTED', N'決済は翌月末予定。農地転用許可取得済。',
       (SELECT UserId FROM dbo.m_user WHERE LoginId = N'buchou');
GO

/* 区画 (住宅物件) */
DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);
DECLARE @sd1 INT = (SELECT SubdivisionId FROM dbo.m_subdivision WHERE SubdivisionCode = N'SD001');
DECLARE @sd2 INT = (SELECT SubdivisionId FROM dbo.m_subdivision WHERE SubdivisionCode = N'SD002');
DECLARE @ld1 INT = (SELECT LandId FROM dbo.t_land_acquisition WHERE LandNo = N'LND-2026-001');
DECLARE @ld2 INT = (SELECT LandId FROM dbo.t_land_acquisition WHERE LandNo = N'LND-2026-002');
DECLARE @uKodate INT = (SELECT UserId FROM dbo.m_user WHERE LoginId = N'kodate');
DECLARE @uBuchou INT = (SELECT UserId FROM dbo.m_user WHERE LoginId = N'buchou');

INSERT INTO dbo.t_house_lot (LotNo, SubdivisionId, LandId, LotName, SaleType, Address, LandArea, BuildingArea, FloorPlan, PlanItemId, ListPrice, LandCost, BuildingBudget, Status, SalesUserId, CompletionDate, Remarks)
SELECT v.LotNo, v.SubdivisionId, v.LandId, v.LotName, v.SaleType, v.Address, v.LandArea, v.BuildingArea, v.FloorPlan,
       (SELECT ItemId FROM dbo.m_item WHERE ItemCode = v.PlanCode),
       v.ListPrice, v.LandCost, v.BuildingBudget, v.Status, @uKodate,
       CASE WHEN v.CompMonths IS NULL THEN NULL ELSE DATEADD(MONTH, v.CompMonths, @today) END,
       v.Remarks
FROM (VALUES
 (N'LOT-SD001-01', @sd1, @ld1, N'グランステージ立川曙 1号地', N'BUILT', N'東京都立川市曙町3-15-1', 142.30, 105.20, N'4LDK', N'H-STD-35', 62800000, 44500000, 17500000, N'DELIVERED',  -6, N'引渡し済。'),
 (N'LOT-SD001-02', @sd1, @ld1, N'グランステージ立川曙 2号地', N'BUILT', N'東京都立川市曙町3-15-2', 138.60, 105.20, N'4LDK', N'H-STD-35', 61500000, 43300000, 17500000, N'DELIVERED',  -4, N'引渡し済。'),
 (N'LOT-SD001-03', @sd1, @ld1, N'グランステージ立川曙 3号地', N'BUILT', N'東京都立川市曙町3-15-3', 145.10, 112.60, N'4LDK', N'H-PRM-40', 72400000, 45400000, 22800000, N'DELIVERED',  -2, N'引渡し済。'),
 (N'LOT-SD001-04', @sd1, @ld1, N'グランステージ立川曙 4号地', N'BUILT', N'東京都立川市曙町3-15-4', 140.80, 105.20, N'4LDK', N'H-ZEH-33', 68900000, 44000000, 19800000, N'BUILDING',    2, N'上棟済。内装工事中。'),
 (N'LOT-SD001-05', @sd1, @ld1, N'グランステージ立川曙 5号地', N'BUILT', N'東京都立川市曙町3-15-5', 139.20, 105.20, N'4LDK', N'H-STD-35', 63200000, 43500000, 17500000, N'CONTRACTED',  4, N'着工前。地鎮祭済。'),
 (N'LOT-SD001-06', @sd1, @ld1, N'グランステージ立川曙 6号地', N'BUILT', N'東京都立川市曙町3-15-6', 152.40, 112.60, N'5LDK', N'H-PRM-40', 74800000, 47600000, 22800000, N'SELLING',     6, N'角地。モデルハウス隣接。'),
 (N'LOT-SD001-07', @sd1, @ld1, N'グランステージ立川曙 7号地', N'BUILT', N'東京都立川市曙町3-15-7', 137.50, 99.40,  N'3LDK', N'H-STD-30', 57600000, 42900000, 15200000, N'SELLING',     7, N'南向き。'),
 (N'LOT-SD001-08', @sd1, @ld1, N'グランステージ立川曙 8号地', N'LANDONLY', N'東京都立川市曙町3-15-8', 144.70, 0, NULL, NULL, 46500000, 45200000, 0, N'SELLING',  NULL, N'土地売り。建築条件付。'),
 (N'LOT-SD002-01', @sd2, @ld2, N'サンライズヒルズ所沢 1号地', N'BUILT', N'埼玉県所沢市日吉町5-8-1', 132.10, 105.20, N'4LDK', N'H-STD-35', 51800000, 30200000, 17500000, N'CONTRACTED',  3, N'ローン審査中。'),
 (N'LOT-SD002-02', @sd2, @ld2, N'サンライズヒルズ所沢 2号地', N'BUILT', N'埼玉県所沢市日吉町5-8-2', 130.50, 99.40,  N'3LDK', N'H-STD-30', 48200000, 29800000, 15200000, N'SELLING',     5, N''),
 (N'LOT-SD002-03', @sd2, @ld2, N'サンライズヒルズ所沢 3号地', N'BUILT', N'埼玉県所沢市日吉町5-8-3', 135.80, 105.20, N'4LDK', N'H-ZEH-33', 55600000, 31000000, 19800000, N'SELLING',     5, N'ZEH仕様。'),
 (N'LOT-SD002-04', @sd2, @ld2, N'サンライズヒルズ所沢 4号地', N'BUILT', N'埼玉県所沢市日吉町5-8-4', 128.90, 99.40,  N'3LDK', N'H-STD-30', 47600000, 29400000, 15200000, N'PLAN',        8, N'造成中。'),
 (N'LOT-SD002-05', @sd2, @ld2, N'サンライズヒルズ所沢 5号地', N'BUILT', N'埼玉県所沢市日吉町5-8-5', 131.40, 99.40,  N'3LDK', N'H-STD-30', 48000000, 29900000, 15200000, N'PLAN',        8, N'造成中。'),
 (N'LOT-SD002-06', @sd2, @ld2, N'サンライズヒルズ所沢 6号地', N'BUILT', N'埼玉県所沢市日吉町5-8-6', 140.20, 112.60, N'4LDK', N'H-PRM-40', 58900000, 31700000, 22800000, N'PLAN',        9, N'造成中。'),
 (N'LOT-ORD-0001', NULL, NULL, N'青木様邸 新築工事',        N'ORDER', N'東京都立川市曙町2-3-4', 165.00, 118.40, N'5LDK', N'H-PRM-40', 38600000, 0, 26400000, N'BUILDING',  1, N'注文住宅。お客様所有地。'),
 (N'LOT-ORD-0002', NULL, NULL, N'本田様邸 新築工事',        N'ORDER', N'東京都立川市幸町3-1',   150.20, 105.20, N'4LDK', N'H-ZEH-33', 31200000, 0, 21600000, N'CONTRACTED', 5, N'注文住宅。地盤改良必要。')
) AS v(LotNo, SubdivisionId, LandId, LotName, SaleType, Address, LandArea, BuildingArea, FloorPlan, PlanCode, ListPrice, LandCost, BuildingBudget, Status, CompMonths, Remarks);
GO

/* 見込客と商談履歴 */
DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);
DECLARE @uKodate INT = (SELECT UserId FROM dbo.m_user WHERE LoginId = N'kodate');

INSERT INTO dbo.t_lead (LeadNo, LeadName, LeadKana, Tel, Email, Address, SourceType, InquiryDate, DesiredArea, BudgetAmount, FamilySize, Rank, Status, SalesUserId, PartnerId, LostReason, Remarks)
SELECT v.LeadNo, v.LeadName, v.LeadKana, v.Tel, v.Email, v.Address, v.SourceType,
       DATEADD(DAY, v.InquiryDays, @today), v.DesiredArea, v.BudgetAmount, v.FamilySize, v.Rank, v.Status, @uKodate,
       (SELECT PartnerId FROM dbo.m_partner WHERE PartnerCode = v.PartnerCode),
       v.LostReason, v.Remarks
FROM (VALUES
 (N'LD-2026-001', N'青木 誠',     N'アオキ マコト',     N'042-111-2222', N'aoki@example.com',   N'東京都立川市曙町2-3-4',       N'EVENT',    -240, N'立川市',   40000000, 4, N'A', N'CONTRACTED', N'C0001', NULL, N'注文住宅で契約。'),
 (N'LD-2026-002', N'石川 裕子',   N'イシカワ ユウコ',   N'042-222-3333', N'ishikawa@example.com', N'東京都八王子市散田町1-2-3', N'WEB',      -210, N'立川市',   65000000, 3, N'A', N'CONTRACTED', N'C0002', NULL, N'1号地でご成約。'),
 (N'LD-2026-003', N'上田 和彦',   N'ウエダ カズヒコ',   N'049-333-4444', N'ueda@example.com',   N'埼玉県川越市脇田本町5-6',   N'PORTAL',   -180, N'所沢市',   55000000, 4, N'A', N'CONTRACTED', N'C0003', NULL, N'2号地でご成約。'),
 (N'LD-2026-004', N'遠藤 真理',   N'エンドウ マリ',     N'047-444-5555', N'endo@example.com',   N'千葉県松戸市新松戸3-1',     N'WEB',      -150, N'立川市',   72000000, 5, N'A', N'CONTRACTED', N'C0004', NULL, N'3号地でご成約。'),
 (N'LD-2026-005', N'大野 隆',     N'オオノ タカシ',     N'045-555-6666', N'ono@example.com',    N'神奈川県横浜市西区高島2-2-2', N'REFERRAL', -120, N'立川市',   70000000, 4, N'A', N'CONTRACTED', N'C0005', NULL, N'4号地でご成約。'),
 (N'LD-2026-006', N'加藤 静香',   N'カトウ シズカ',     N'042-666-7777', N'kato@example.com',   N'東京都立川市錦町1-4-5',     N'EVENT',     -90, N'立川市',   63000000, 3, N'A', N'CONTRACTED', N'C0006', NULL, N'5号地でご成約。'),
 (N'LD-2026-007', N'木村 亮',     N'キムラ リョウ',     N'04-2777-8888', N'kimura@example.com', N'埼玉県所沢市日吉町3-3',     N'WEB',       -75, N'所沢市',   52000000, 4, N'A', N'CONTRACTED', N'C0007', NULL, N'所沢1号地でご成約。'),
 (N'LD-2026-008', N'桑原 直美',   N'クワバラ ナオミ',   N'042-888-9999', N'kuwabara@example.com', N'東京都多摩市永山1-1-1',   N'PORTAL',    -60, N'立川市',   60000000, 2, N'B', N'NEGOTIATE',  NULL,   NULL, N'6号地を検討中。資金計画を提示済。'),
 (N'LD-2026-009', N'小池 洋平',   N'コイケ ヨウヘイ',   N'042-999-0000', N'koike@example.com',  N'神奈川県相模原市中央区相模原4-4', N'WEB', -45, N'所沢市', 50000000, 3, N'B', N'NEGOTIATE', NULL, NULL, N'所沢3号地を検討。他社と比較中。'),
 (N'LD-2026-010', N'斉藤 麻衣',   N'サイトウ マイ',     N'048-100-1111', N'saito@example.com',  N'埼玉県さいたま市大宮区桜木町2-2', N'EVENT', -30, N'川越市', 45000000, 3, N'B', N'OPEN',      NULL,   NULL, N'川越分譲地の販売開始待ち。'),
 (N'LD-2026-011', N'柴田 聡',     N'シバタ サトシ',     N'042-101-2222', N'shibata@example.com', N'東京都国立市東1-5-5',      N'WALKIN',    -21, N'立川市',   58000000, 4, N'C', N'OPEN',      NULL,   NULL, N'初回来場。資金計画これから。'),
 (N'LD-2026-012', N'杉本 千夏',   N'スギモト チナツ',   N'042-102-3333', N'sugimoto@example.com', N'東京都府中市府中町1-2',   N'WEB',       -14, N'立川市',   55000000, 2, N'C', N'OPEN',      NULL,   NULL, N'資料請求のみ。'),
 (N'LD-2026-013', N'高木 信二',   N'タカギ シンジ',     N'047-103-4444', N'takagi@example.com', N'千葉県市川市八幡3-3-3',     N'PORTAL',     -7, N'所沢市',   48000000, 3, N'C', N'OPEN',      NULL,   NULL, N'来場予約済。'),
 (N'LD-2026-014', N'谷口 恵',     N'タニグチ メグミ',   N'046-104-5555', N'taniguchi@example.com', N'神奈川県厚木市中町2-2-2', N'WEB',      -100, N'立川市',  42000000, 2, N'D', N'LOST',      NULL, N'予算が合わず', N'他社の建売を購入。'),
 (N'LD-2026-015', N'中島 博之',   N'ナカジマ ヒロユキ', N'03-3105-6666', N'nakajima@example.com', N'東京都荒川区西日暮里5-5', N'EVENT',    -130, N'立川市',   80000000, 5, N'D', N'LOST',      NULL, N'転勤のため中止', N'転勤が決まり検討中止。'),
 (N'LD-2026-016', N'本田 正',     N'ホンダ タダシ',     N'042-111-3333', N'honda@example.com',  N'東京都立川市幸町3-1',       N'REFERRAL',  -55, N'立川市',   35000000, 3, N'A', N'CONTRACTED', N'C0021', NULL, N'注文住宅で契約。')
) AS v(LeadNo, LeadName, LeadKana, Tel, Email, Address, SourceType, InquiryDays, DesiredArea, BudgetAmount, FamilySize, Rank, Status, PartnerCode, LostReason, Remarks);

INSERT INTO dbo.t_visit_log (LeadId, VisitDate, VisitType, LotId, StaffUserId, Content, NextAction, NextActionDate)
SELECT l.LeadId, DATEADD(DAY, v.OffsetDays, @today), v.VisitType,
       (SELECT LotId FROM dbo.t_house_lot WHERE LotNo = v.LotNo),
       @uKodate, v.Content, v.NextAction,
       CASE WHEN v.NextDays IS NULL THEN NULL ELSE DATEADD(DAY, v.NextDays, @today) END
FROM (VALUES
 (N'LD-2026-008', -60, N'SHOWROOM', N'LOT-SD001-06', N'モデルハウスをご見学。6号地の角地と日当たりを評価。ご主人は在宅勤務のため書斎を希望。', N'資金計画書を作成して提示', -40),
 (N'LD-2026-008', -40, N'VISIT',    N'LOT-SD001-06', N'ご自宅訪問。資金計画書を提示。自己資金1,200万円、借入希望5,000万円。', N'住宅ローン事前審査の申込', -20),
 (N'LD-2026-008', -12, N'SITE',     N'LOT-SD001-06', N'現地ご案内。区画の広さと通学路をご確認。奥様のご両親も同行。', N'間取り変更プランを提示', 5),
 (N'LD-2026-009', -45, N'SHOWROOM', N'LOT-SD002-03', N'所沢展示場に来場。ZEH仕様の光熱費シミュレーションに関心。', N'他社比較資料を用意', -25),
 (N'LD-2026-009', -25, N'ONLINE',   N'LOT-SD002-03', N'オンライン商談。ZEH補助金の適用可否を説明。', N'補助金申請スケジュールを提示', 7),
 (N'LD-2026-010', -30, N'SHOWROOM', NULL,            N'川越分譲地の販売時期をお問い合わせ。予定価格帯をご案内。', N'販売開始時に連絡', 60),
 (N'LD-2026-011', -21, N'SHOWROOM', N'LOT-SD001-07', N'飛び込みで来場。まずは情報収集の段階。', N'資料送付とメール登録', -14),
 (N'LD-2026-012', -14, N'CALL',     NULL,            N'資料請求へのフォローコール。来場は未定。', N'1か月後に再フォロー', 16),
 (N'LD-2026-013',  -7, N'CALL',     N'LOT-SD002-02', N'ポータル経由の反響。今週末の来場を予約。', N'来場対応', 3),
 (N'LD-2026-002', -200, N'SHOWROOM', N'LOT-SD001-01', N'モデルハウス見学。1号地を第一希望。', N'契約条件の調整', -190),
 (N'LD-2026-005', -115, N'SITE',    N'LOT-SD001-04', N'現地確認。ZEH仕様への変更を希望。', N'見積再作成', -110)
) AS v(LeadNo, OffsetDays, VisitType, LotNo, Content, NextAction, NextDays)
INNER JOIN dbo.t_lead l ON l.LeadNo = v.LeadNo;
GO

/* 売買契約・資金計画 */
DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);
DECLARE @uKodate INT = (SELECT UserId FROM dbo.m_user WHERE LoginId = N'kodate');
DECLARE @uBuchou INT = (SELECT UserId FROM dbo.m_user WHERE LoginId = N'buchou');

INSERT INTO dbo.t_sales_contract (ContractNo, ContractDate, LotId, LeadId, PartnerId, ContractType, LandPrice, BuildingPrice, OptionPrice, TaxAmount, TotalAmount, DepositAmount, LoanAmount, LoanBankId, LoanApproved, PlannedHandover, SalesUserId, Status, Remarks, CreatedBy)
SELECT v.ContractNo, DATEADD(DAY, v.ContractDays, @today),
       (SELECT LotId    FROM dbo.t_house_lot WHERE LotNo  = v.LotNo),
       (SELECT LeadId   FROM dbo.t_lead      WHERE LeadNo = v.LeadNo),
       (SELECT PartnerId FROM dbo.m_partner  WHERE PartnerCode = v.PartnerCode),
       v.ContractType, v.LandPrice, v.BuildingPrice, v.OptionPrice,
       CAST((v.BuildingPrice + v.OptionPrice) * 0.10 AS DECIMAL(18,2)),
       v.LandPrice + v.BuildingPrice + v.OptionPrice + CAST((v.BuildingPrice + v.OptionPrice) * 0.10 AS DECIMAL(18,2)),
       v.DepositAmount, v.LoanAmount,
       (SELECT PartnerId FROM dbo.m_partner WHERE PartnerCode = v.BankCode),
       v.LoanApproved, DATEADD(DAY, v.HandoverDays, @today), @uKodate, v.Status, v.Remarks, @uKodate
FROM (VALUES
 (N'SC-2026-001', -195, N'LOT-SD001-01', N'LD-2026-002', N'C0002', N'SALE', 44500000, 16600000,  1450000,  6000000, 45000000, N'B0001', 1, -182, N'DELIVERED', N'太陽光を追加。'),
 (N'SC-2026-002', -140, N'LOT-SD001-02', N'LD-2026-003', N'C0003', N'SALE', 43300000, 16600000,   580000,  5000000, 44000000, N'B0001', 1, -120, N'DELIVERED', N'床暖房を追加。'),
 (N'SC-2026-003',  -95, N'LOT-SD001-03', N'LD-2026-004', N'C0004', N'SALE', 45400000, 24200000,  1200000,  7000000, 52000000, N'B0002', 1,  -62, N'DELIVERED', N'外構工事を含む。'),
 (N'SC-2026-004',  -70, N'LOT-SD001-04', N'LD-2026-005', N'C0005', N'SALE', 44000000, 21600000,   800000,  6500000, 48000000, N'B0001', 1,   58, N'APPROVED',  N'ZEH仕様。内装工事中。'),
 (N'SC-2026-005',  -35, N'LOT-SD001-05', N'LD-2026-006', N'C0006', N'SALE', 43500000, 16600000,   420000,  6000000, 44000000, N'B0002', 1,  120, N'APPROVED',  N'着工前。'),
 (N'SC-2026-006',  -50, N'LOT-SD002-01', N'LD-2026-007', N'C0007', N'SALE', 30200000, 16600000,   380000,  5000000, 38000000, N'B0002', 0,   92, N'APPROVED',  N'ローン本審査中。'),
 (N'SC-2026-007', -210, N'LOT-ORD-0001', N'LD-2026-001', N'C0001', N'BUILD',        0, 32000000,  1450000,  8000000, 28000000, N'B0001', 1,   30, N'APPROVED',  N'注文住宅。お客様所有地。'),
 (N'SC-2026-008',  -45, N'LOT-ORD-0002', N'LD-2026-016', N'C0021', N'BUILD',        0, 27800000,  1200000,  6000000, 24000000, N'B0002', 1,  150, N'PENDING',   N'注文住宅。役員承認待ち。')
) AS v(ContractNo, ContractDays, LotNo, LeadNo, PartnerCode, ContractType, LandPrice, BuildingPrice, OptionPrice, DepositAmount, LoanAmount, BankCode, LoanApproved, HandoverDays, Status, Remarks);

/* 資金計画 : 手付金 → 着工金 → 上棟金 → 最終金 (ローン実行) */
/* 請求と入金はアプリ側の処理 (SalesContractService.BillSchedule / ReceiptService) で作るため、
   ここでは予定だけを入れておく。 */
INSERT INTO dbo.t_contract_schedule (ContractId, SeqNo, PaymentType, PlannedDate, PlannedAmount, ReceivedAmount, Status, Note)
SELECT c.ContractId, s.SeqNo, s.PaymentType,
       DATEADD(DAY, s.OffsetDays, c.ContractDate),
       CAST(c.TotalAmount * s.Ratio AS DECIMAL(18,2)),
       0, N'PLAN',
       s.Note
FROM dbo.t_sales_contract c
CROSS JOIN (VALUES
 (1, N'DEPOSIT',  0,   0.10, N'契約時手付金'),
 (2, N'INTERIM',  45,  0.30, N'着工金'),
 (3, N'INTERIM',  105, 0.30, N'上棟金'),
 (4, N'FINAL',    170, 0.30, N'引渡し時最終金 (ローン実行)')
) AS s(SeqNo, PaymentType, OffsetDays, Ratio, Note)
WHERE c.Status <> N'CANCELED';
GO

/* 工事と工程進捗 */
DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);
DECLARE @uBuchou INT = (SELECT UserId FROM dbo.m_user WHERE LoginId = N'buchou');

INSERT INTO dbo.t_construction (ConstructionNo, SegmentCode, LotId, ConstructionName, ContractorId, PlannedStart, PlannedEnd, ActualStart, ActualEnd, BudgetAmount, ActualCost, ProgressRate, Status, SiteManagerId, Remarks)
SELECT v.ConstructionNo, N'01',
       (SELECT LotId FROM dbo.t_house_lot WHERE LotNo = v.LotNo),
       v.ConstructionName,
       (SELECT PartnerId FROM dbo.m_partner WHERE PartnerCode = v.ContractorCode),
       DATEADD(DAY, v.PlanStartDays, @today), DATEADD(DAY, v.PlanEndDays, @today),
       CASE WHEN v.ActStartDays IS NULL THEN NULL ELSE DATEADD(DAY, v.ActStartDays, @today) END,
       CASE WHEN v.ActEndDays   IS NULL THEN NULL ELSE DATEADD(DAY, v.ActEndDays,   @today) END,
       v.BudgetAmount, v.ActualCost, v.ProgressRate, v.Status, @uBuchou, v.Remarks
FROM (VALUES
 (N'CON-2026-001', N'LOT-SD001-01', N'立川曙 1号地 新築工事', N'S0001', -180, -60, -180, -62, 17500000, 17120000, 100.0, N'COMPLETED', N'完了検査済。'),
 (N'CON-2026-002', N'LOT-SD001-02', N'立川曙 2号地 新築工事', N'S0001', -150, -30, -150, -35, 17500000, 17860000, 100.0, N'COMPLETED', N'一部仕様変更で予算超過。'),
 (N'CON-2026-003', N'LOT-SD001-03', N'立川曙 3号地 新築工事', N'S0001', -120,  -5, -118,  -8, 22800000, 22450000, 100.0, N'COMPLETED', N'完了検査済。'),
 (N'CON-2026-004', N'LOT-SD001-04', N'立川曙 4号地 新築工事', N'S0001',  -80,  50,  -78, NULL, 19800000, 12600000,  62.0, N'STARTED',   N'内装工事中。'),
 (N'CON-2026-005', N'LOT-SD001-05', N'立川曙 5号地 新築工事', N'S0002',   10, 130, NULL, NULL, 17500000,        0,   0.0, N'PLAN',      N'地鎮祭済。着工待ち。'),
 (N'CON-2026-006', N'LOT-SD002-01', N'所沢 1号地 新築工事',   N'S0002',   20, 140, NULL, NULL, 17500000,        0,   0.0, N'PLAN',      N'ローン本審査の結果待ち。'),
 (N'CON-2026-007', N'LOT-ORD-0001', N'青木様邸 新築工事',     N'S0001', -100,  25, -100, NULL, 26400000, 19800000,  78.0, N'STARTED',   N'外構工事を残すのみ。')
) AS v(ConstructionNo, LotNo, ConstructionName, ContractorCode, PlanStartDays, PlanEndDays, ActStartDays, ActEndDays, BudgetAmount, ActualCost, ProgressRate, Status, Remarks);

/* 標準工程 : 着工から完成までの 8 ステップを全工事に作る */
INSERT INTO dbo.t_construction_progress (ConstructionId, StepNo, StepName, PlannedDate, ActualDate, ProgressRate, CheckedBy, Note)
SELECT c.ConstructionId, s.StepNo, s.StepName,
       DATEADD(DAY, s.OffsetDays, ISNULL(c.ActualStart, c.PlannedStart)),
       CASE WHEN c.ActualStart IS NOT NULL
             AND DATEADD(DAY, s.OffsetDays, c.ActualStart) <= @today
            THEN DATEADD(DAY, s.OffsetDays, c.ActualStart) ELSE NULL END,
       s.Rate, @uBuchou, s.Note
FROM dbo.t_construction c
CROSS JOIN (VALUES
 (1, N'地盤調査・改良',   0,  10.0, N'スウェーデン式サウンディング試験'),
 (2, N'基礎工事',        10,  25.0, N'配筋検査あり'),
 (3, N'建方・上棟',      35,  45.0, N'上棟式'),
 (4, N'屋根・外壁',      55,  60.0, N'防水検査あり'),
 (5, N'サッシ・断熱',    70,  70.0, N'気密測定'),
 (6, N'内装造作',        90,  85.0, N''),
 (7, N'設備・電気',     105,  93.0, N'通水・通電確認'),
 (8, N'完了検査・引渡準備', 118, 100.0, N'社内検査 + 完了検査')
) AS s(StepNo, StepName, OffsetDays, Rate, Note);
GO

/* 実行予算・発注・原価実績 */
DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);
DECLARE @uBuchou INT = (SELECT UserId FROM dbo.m_user WHERE LoginId = N'buchou');

INSERT INTO dbo.t_budget (BudgetNo, SegmentCode, ConstructionId, BudgetName, TotalAmount, Version, Status, CreatedBy)
SELECT N'BGT-' + RIGHT(c.ConstructionNo, 8), N'01', c.ConstructionId,
       c.ConstructionName + N' 実行予算', c.BudgetAmount, 1,
       CASE WHEN c.Status = N'PLAN' THEN N'PENDING' ELSE N'APPROVED' END, @uBuchou
FROM dbo.t_construction c;

INSERT INTO dbo.t_budget_line (BudgetId, LineNumber, CostType, Description, Quantity, UnitName, UnitPrice, Amount, SupplierId)
SELECT b.BudgetId, s.LineNumber, s.CostType, s.Description, 1, N'式',
       CAST(b.TotalAmount * s.Ratio AS DECIMAL(18,2)),
       CAST(b.TotalAmount * s.Ratio AS DECIMAL(18,2)),
       (SELECT PartnerId FROM dbo.m_partner WHERE PartnerCode = s.SupplierCode)
FROM dbo.t_budget b
CROSS JOIN (VALUES
 (1, N'MATERIAL',  N'構造材・建材一式',   0.28, N'S0006'),
 (2, N'OUTSOURCE', N'基礎工事',           0.12, N'S0002'),
 (3, N'OUTSOURCE', N'大工工事',           0.22, N'S0001'),
 (4, N'OUTSOURCE', N'内装仕上工事',       0.14, N'S0003'),
 (5, N'OUTSOURCE', N'設備・電気工事',     0.13, N'S0004'),
 (6, N'OUTSOURCE', N'外構工事',           0.06, N'S0005'),
 (7, N'EXPENSE',   N'現場経費・諸経費',   0.05, NULL)
) AS s(LineNumber, CostType, Description, Ratio, SupplierCode);

/* 発注 : 予算明細のうち外注分を発注に展開 */
INSERT INTO dbo.t_purchase_order (OrderNo, OrderDate, SegmentCode, ConstructionId, SupplierId, Subject, Amount, TaxAmount, TotalAmount, DeliveryDate, Status, CreatedBy)
SELECT N'PO-' + RIGHT(c.ConstructionNo, 8) + N'-' + RIGHT(N'0' + CAST(bl.LineNumber AS NVARCHAR(2)), 2),
       ISNULL(c.ActualStart, c.PlannedStart), N'01', c.ConstructionId, bl.SupplierId,
       c.ConstructionName + N' ' + bl.Description,
       bl.Amount, CAST(bl.Amount * 0.10 AS DECIMAL(18,2)), CAST(bl.Amount * 1.10 AS DECIMAL(18,2)),
       c.PlannedEnd,
       CASE WHEN c.Status = N'COMPLETED' THEN N'CLOSED'
            WHEN c.Status = N'STARTED'   THEN N'APPROVED'
            ELSE N'DRAFT' END,
       @uBuchou
FROM dbo.t_budget b
INNER JOIN dbo.t_construction c ON c.ConstructionId = b.ConstructionId
INNER JOIN dbo.t_budget_line bl ON bl.BudgetId = b.BudgetId
WHERE bl.SupplierId IS NOT NULL;

INSERT INTO dbo.t_purchase_order_line (OrderId, LineNumber, CostType, Description, Quantity, UnitName, UnitPrice, Amount)
SELECT po.OrderId, 1, N'OUTSOURCE', po.Subject, 1, N'式', po.Amount, po.Amount
FROM dbo.t_purchase_order po;

/* 原価実績 : 完成・進行中の工事について、進捗率に応じて計上 */
INSERT INTO dbo.t_cost_actual (CostNo, CostDate, SegmentCode, ConstructionId, LotId, OrderId, CostType, SupplierId, Description, Amount, TaxAmount, CreatedBy)
SELECT N'CST-' + RIGHT(po.OrderNo, 11), DATEADD(DAY, 30, po.OrderDate), N'01',
       po.ConstructionId, c.LotId, po.OrderId, N'OUTSOURCE', po.SupplierId,
       po.Subject + N' 出来高計上',
       CAST(po.Amount * (c.ProgressRate / 100.0) AS DECIMAL(18,2)),
       CAST(po.Amount * (c.ProgressRate / 100.0) * 0.10 AS DECIMAL(18,2)),
       @uBuchou
FROM dbo.t_purchase_order po
INNER JOIN dbo.t_construction c ON c.ConstructionId = po.ConstructionId
WHERE c.ProgressRate > 0;

/* 土地原価を区画へ計上 (販売済・建築中のもの) */
INSERT INTO dbo.t_cost_actual (CostNo, CostDate, SegmentCode, LotId, CostType, SupplierId, Description, Amount, TaxAmount, CreatedBy)
SELECT N'CST-LAND-' + RIGHT(l.LotNo, 9), DATEADD(MONTH, -12, @today), N'01',
       l.LotId, N'LAND',
       (SELECT PartnerId FROM dbo.m_partner WHERE PartnerCode = N'S0012'),
       l.LotName + N' 土地原価',
       l.LandCost, 0, @uBuchou
FROM dbo.t_house_lot l
WHERE l.LandCost > 0;
GO

/* 引渡しと引渡し物件台帳 (⑤ の起点) */
DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);
DECLARE @uAfter INT = (SELECT UserId FROM dbo.m_user WHERE LoginId = N'after');
DECLARE @uKodate INT = (SELECT UserId FROM dbo.m_user WHERE LoginId = N'kodate');

INSERT INTO dbo.t_handover (HandoverNo, ContractId, LotId, HandoverDate, InspectionDate, DefectCount, StaffUserId, KeyCount, Status, Remarks)
SELECT N'HO-' + RIGHT(c.ContractNo, 8), c.ContractId, c.LotId, c.PlannedHandover,
       DATEADD(DAY, -7, c.PlannedHandover), v.DefectCount, @uKodate, 3, N'DONE', v.Remarks
FROM dbo.t_sales_contract c
INNER JOIN (VALUES
 (N'SC-2026-001', 2, N'内覧時の指摘2件は引渡し前に是正済。'),
 (N'SC-2026-002', 0, N'指摘なし。'),
 (N'SC-2026-003', 1, N'クロスの浮き1件。引渡し後に補修。')
) AS v(ContractNo, DefectCount, Remarks) ON v.ContractNo = c.ContractNo;

/* 引渡し物件台帳 : 今回引き渡した 3 件 + 過去に引き渡した 9 件 */
INSERT INTO dbo.t_delivered_property (PropertyNo, LotId, HandoverId, PropertyName, Address, OwnerPartnerId, DeliveryDate, BuildingArea, FloorPlan, ChargeUserId, MaintenanceFee, IsUnderContract, Status, Remarks)
SELECT N'PR-' + RIGHT(h.HandoverNo, 8), h.LotId, h.HandoverId, l.LotName, l.Address,
       c.PartnerId, h.HandoverDate, l.BuildingArea, l.FloorPlan, @uAfter, 0, 0, N'ACTIVE', N'新規引渡し。'
FROM dbo.t_handover h
INNER JOIN dbo.t_house_lot l       ON l.LotId = h.LotId
INNER JOIN dbo.t_sales_contract c  ON c.ContractId = h.ContractId;

/* 過去の引渡し物件 (アフター事業の母数)。引渡し後の経過月をばらけさせる。 */
INSERT INTO dbo.t_delivered_property (PropertyNo, PropertyName, Address, OwnerPartnerId, DeliveryDate, BuildingArea, FloorPlan, ChargeUserId, MaintenanceFee, IsUnderContract, Status, Remarks)
SELECT v.PropertyNo, v.PropertyName, v.Address,
       (SELECT PartnerId FROM dbo.m_partner WHERE PartnerCode = v.PartnerCode),
       DATEADD(MONTH, v.ElapsedMonths, @today), v.BuildingArea, v.FloorPlan, @uAfter,
       v.MaintenanceFee, v.IsUnderContract, N'ACTIVE', v.Remarks
FROM (VALUES
 (N'PR-2019-0101', N'桑原様邸',   N'東京都多摩市永山1-1-1',        N'C0008', -86, 105.20, N'4LDK', 38000, 1, N'定期メンテナンス契約あり。'),
 (N'PR-2020-0102', N'小池様邸',   N'神奈川県相模原市中央区相模原4-4', N'C0009', -74,  99.40, N'3LDK',     0, 0, N''),
 (N'PR-2021-0103', N'斉藤様邸',   N'埼玉県さいたま市大宮区桜木町2-2', N'C0010', -62, 112.60, N'5LDK', 38000, 1, N'定期メンテナンス契約あり。'),
 (N'PR-2022-0104', N'柴田様邸',   N'東京都国立市東1-5-5',          N'C0011', -50, 105.20, N'4LDK',     0, 0, N''),
 (N'PR-2023-0105', N'杉本様邸',   N'東京都府中市府中町1-2',        N'C0012', -38,  99.40, N'3LDK',     0, 0, N''),
 (N'PR-2024-0106', N'高木様邸',   N'千葉県市川市八幡3-3-3',        N'C0013', -26, 105.20, N'4LDK', 38000, 1, N'定期メンテナンス契約あり。'),
 (N'PR-2025-0107', N'谷口様邸',   N'神奈川県厚木市中町2-2-2',      N'C0014', -14, 112.60, N'4LDK',     0, 0, N''),
 (N'PR-2025-0108', N'中島様邸',   N'東京都荒川区西日暮里5-5',      N'C0015',  -8, 105.20, N'4LDK',     0, 0, N''),
 (N'PR-2026-0109', N'西村様邸',   N'東京都豊島区南池袋1-1-1',      N'C0016',  -4,  99.40, N'3LDK',     0, 0, N'')
) AS v(PropertyNo, PropertyName, Address, PartnerCode, ElapsedMonths, BuildingArea, FloorPlan, MaintenanceFee, IsUnderContract, Remarks);
GO

/*====================================================================
 * ② 大型モール開発事業
 *==================================================================*/
DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);
DECLARE @uMall INT = (SELECT UserId FROM dbo.m_user WHERE LoginId = N'mall');

INSERT INTO dbo.t_dev_project (ProjectNo, ProjectName, Prefecture, Address, SiteArea, TotalFloorArea, LeasableArea, PlannedOpenDate, ActualOpenDate, TotalInvestment, ActualCost, TargetNoi, Status, ManagerUserId, DepartmentId, Remarks, CreatedBy)
SELECT v.ProjectNo, v.ProjectName, v.Prefecture, v.Address, v.SiteArea, v.TotalFloorArea, v.LeasableArea,
       DATEADD(MONTH, v.PlannedOpenMonths, @today),
       CASE WHEN v.ActualOpenMonths IS NULL THEN NULL ELSE DATEADD(MONTH, v.ActualOpenMonths, @today) END,
       v.TotalInvestment, v.ActualCost, v.TargetNoi, v.Status, @uMall,
       (SELECT DepartmentId FROM dbo.m_department WHERE DepartmentCode = N'3100'),
       v.Remarks, @uMall
FROM (VALUES
 (N'DEV-2023-001', N'サンモール立川 開発プロジェクト', N'東京都', N'東京都立川市緑町6-1', 48200.00, 96500.00, 62000.00,
  -18, -18, 28500000000, 27980000000, 2100000000, N'OPENED',   N'2025年開業。稼働中。'),
 (N'DEV-2026-002', N'グリーンモール川越 開発プロジェクト', N'埼玉県', N'埼玉県川越市新宿町9-1', 36800.00, 72400.00, 46500.00,
  14, NULL, 19800000000, 8420000000, 1450000000, N'BUILDING', N'躯体工事中。テナント誘致と並行。'),
 (N'DEV-2026-003', N'ベイサイドモール横浜 開発計画', N'神奈川県', N'神奈川県横浜市西区みなとみらい7-1', 52000.00, 108000.00, 71000.00,
  32, NULL, 34200000000, 0, 2600000000, N'PENDING',  N'取締役会決議待ち。用地取得の基本合意済。')
) AS v(ProjectNo, ProjectName, Prefecture, Address, SiteArea, TotalFloorArea, LeasableArea, PlannedOpenMonths, ActualOpenMonths, TotalInvestment, ActualCost, TargetNoi, Status, Remarks);

/* フェーズ */
INSERT INTO dbo.t_dev_phase (DevProjectId, StepNo, PhaseName, PlannedStart, PlannedEnd, ActualStart, ActualEnd, BudgetAmount, ActualAmount, ProgressRate, Status, Note)
SELECT d.DevProjectId, s.StepNo, s.PhaseName,
       DATEADD(MONTH, s.StartOffset, d.PlannedOpenDate), DATEADD(MONTH, s.EndOffset, d.PlannedOpenDate),
       CASE WHEN d.Status IN (N'OPENED', N'BUILDING') AND DATEADD(MONTH, s.StartOffset, d.PlannedOpenDate) <= @today
            THEN DATEADD(MONTH, s.StartOffset, d.PlannedOpenDate) ELSE NULL END,
       CASE WHEN d.Status IN (N'OPENED', N'BUILDING') AND DATEADD(MONTH, s.EndOffset, d.PlannedOpenDate) <= @today
            THEN DATEADD(MONTH, s.EndOffset, d.PlannedOpenDate) ELSE NULL END,
       CAST(d.TotalInvestment * s.Ratio AS DECIMAL(18,2)),
       CASE WHEN d.Status IN (N'OPENED', N'BUILDING') AND DATEADD(MONTH, s.EndOffset, d.PlannedOpenDate) <= @today
            THEN CAST(d.TotalInvestment * s.Ratio AS DECIMAL(18,2)) ELSE 0 END,
       CASE WHEN d.Status IN (N'OPENED', N'BUILDING') AND DATEADD(MONTH, s.EndOffset, d.PlannedOpenDate) <= @today
            THEN 100.0 ELSE 0.0 END,
       CASE WHEN d.Status IN (N'OPENED', N'BUILDING') AND DATEADD(MONTH, s.EndOffset, d.PlannedOpenDate) <= @today
            THEN N'DONE' ELSE N'PLAN' END,
       s.Note
FROM dbo.t_dev_project d
CROSS JOIN (VALUES
 (1, N'用地取得',       -48, -42, 0.42, N'地権者交渉・用地取得'),
 (2, N'基本設計',       -42, -36, 0.03, N'ゾーニング・MD計画'),
 (3, N'実施設計・確認申請', -36, -30, 0.04, N'建築確認申請'),
 (4, N'造成・基礎工事', -30, -20, 0.12, N''),
 (5, N'本体施工',       -20,  -6, 0.32, N'躯体・外装・共用部'),
 (6, N'テナント工事',    -6,  -1, 0.05, N'内装制限の確認'),
 (7, N'開業準備',        -3,   0, 0.02, N'什器搬入・販促')
) AS s(StepNo, PhaseName, StartOffset, EndOffset, Ratio, Note);

/* 資金調達 */
INSERT INTO dbo.t_dev_funding (DevProjectId, FundingType, PartnerId, Amount, InterestRate, ExecuteDate, RepayStartDate, RepayMonths, Status, Note)
SELECT d.DevProjectId, v.FundingType,
       (SELECT PartnerId FROM dbo.m_partner WHERE PartnerCode = v.PartnerCode),
       CAST(d.TotalInvestment * v.Ratio AS DECIMAL(18,2)), v.Rate,
       CASE WHEN d.Status = N'PENDING' THEN NULL ELSE DATEADD(MONTH, -36, @today) END,
       CASE WHEN d.Status = N'PENDING' THEN NULL ELSE DATEADD(MONTH, -12, @today) END,
       v.RepayMonths,
       CASE WHEN d.Status = N'PENDING' THEN N'PLAN' ELSE N'EXECUTED' END,
       v.Note
FROM dbo.t_dev_project d
CROSS JOIN (VALUES
 (N'LOAN',     N'B0001', 0.45, 0.0125, 240, N'シンジケートローン (幹事行)'),
 (N'LOAN',     N'B0003', 0.25, 0.0095, 240, N'協調融資'),
 (N'INTERNAL', NULL,     0.30, 0.0000,   0, N'自己資金')
) AS v(FundingType, PartnerCode, Ratio, Rate, RepayMonths, Note);

/* 開発原価 (進行中・完了プロジェクト) */
INSERT INTO dbo.t_cost_actual (CostNo, CostDate, SegmentCode, DevProjectId, CostType, SupplierId, Description, Amount, TaxAmount, CreatedBy)
SELECT N'CST-DEV-' + RIGHT(d.ProjectNo, 8) + N'-' + RIGHT(N'0' + CAST(p.StepNo AS NVARCHAR(2)), 2),
       ISNULL(p.ActualEnd, @today), N'02', d.DevProjectId,
       CASE WHEN p.StepNo = 1 THEN N'LAND' WHEN p.StepNo IN (2,3) THEN N'EXPENSE' ELSE N'OUTSOURCE' END,
       (SELECT PartnerId FROM dbo.m_partner WHERE PartnerCode = CASE WHEN p.StepNo = 1 THEN N'S0012' WHEN p.StepNo IN (2,3) THEN N'S0010' ELSE N'S0001' END),
       d.ProjectName + N' ' + p.PhaseName, p.ActualAmount,
       CASE WHEN p.StepNo = 1 THEN 0 ELSE CAST(p.ActualAmount * 0.10 AS DECIMAL(18,2)) END,
       @uMall
FROM dbo.t_dev_project d
INNER JOIN dbo.t_dev_phase p ON p.DevProjectId = d.DevProjectId
WHERE p.ActualAmount > 0;
GO

/* モール施設・区画・テナント契約 */
DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);
DECLARE @uMall INT = (SELECT UserId FROM dbo.m_user WHERE LoginId = N'mall');

INSERT INTO dbo.m_mall (MallCode, MallName, DevProjectId, Address, OpenDate, FloorCount, LeasableArea, ParkingCount, ManagerUserId)
SELECT N'MALL01', N'サンモール立川',
       (SELECT DevProjectId FROM dbo.t_dev_project WHERE ProjectNo = N'DEV-2023-001'),
       N'東京都立川市緑町6-1', DATEADD(MONTH, -18, @today), 5, 62000.00, 2400, @uMall
UNION ALL
SELECT N'MALL02', N'グリーンモール川越',
       (SELECT DevProjectId FROM dbo.t_dev_project WHERE ProjectNo = N'DEV-2026-002'),
       N'埼玉県川越市新宿町9-1', DATEADD(MONTH, 14, @today), 4, 46500.00, 1800, @uMall;

/* 区画 : 立川 18 区画 / 川越 12 区画 */
INSERT INTO dbo.m_mall_unit (MallId, UnitCode, UnitName, FloorNo, Area, CategoryName, BaseRentPerSqm, Status)
SELECT m.MallId,
       v.FloorNo + N'-' + RIGHT(N'00' + CAST(n.Num AS NVARCHAR(3)), 3),
       v.FloorNo + N'階 ' + v.CategoryName + N'区画' + CAST(n.Num AS NVARCHAR(3)),
       v.FloorNo,
       v.BaseArea + (n.Num * 15.5),
       v.CategoryName, v.RentPerSqm, N'VACANT'
FROM dbo.m_mall m
CROSS JOIN (VALUES (N'1', N'物販', 320.00, 9800.00), (N'2', N'物販', 280.00, 8600.00),
                   (N'3', N'飲食', 180.00, 9200.00), (N'4', N'サービス', 420.00, 7400.00)) AS v(FloorNo, CategoryName, BaseArea, RentPerSqm)
CROSS JOIN (VALUES (1),(2),(3),(4)) AS n(Num)
WHERE m.MallCode = N'MALL01'
UNION ALL
SELECT m.MallId,
       v.FloorNo + N'-' + RIGHT(N'00' + CAST(n.Num AS NVARCHAR(3)), 3),
       v.FloorNo + N'階 ' + v.CategoryName + N'区画' + CAST(n.Num AS NVARCHAR(3)),
       v.FloorNo,
       v.BaseArea + (n.Num * 12.0),
       v.CategoryName, v.RentPerSqm, N'VACANT'
FROM dbo.m_mall m
CROSS JOIN (VALUES (N'1', N'物販', 300.00, 8200.00), (N'2', N'物販', 260.00, 7400.00),
                   (N'3', N'飲食', 160.00, 7800.00)) AS v(FloorNo, CategoryName, BaseArea, RentPerSqm)
CROSS JOIN (VALUES (1),(2),(3),(4)) AS n(Num)
WHERE m.MallCode = N'MALL02';

/* テナント契約 (立川 : 開業済み区画へ) */
INSERT INTO dbo.t_tenant_contract (ContractNo, UnitId, PartnerId, ShopName, ContractDate, StartDate, EndDate, OpenDate, BaseRent, CommonFee, SalesRatePct, MinGuaranteeRent, DepositAmount, KeyMoney, Status, Remarks, CreatedBy)
SELECT N'TC-2025-' + RIGHT(N'00' + CAST(ROW_NUMBER() OVER (ORDER BY u.UnitId) AS NVARCHAR(3)), 3),
       u.UnitId, p.PartnerId, v.ShopName,
       DATEADD(MONTH, -22, @today), DATEADD(MONTH, -18, @today), DATEADD(MONTH, 42, @today), DATEADD(MONTH, -18, @today),
       CAST(u.Area * u.BaseRentPerSqm AS DECIMAL(18,2)),
       CAST(u.Area * 1800 AS DECIMAL(18,2)),
       v.SalesRatePct,
       CAST(u.Area * u.BaseRentPerSqm * 0.9 AS DECIMAL(18,2)),
       CAST(u.Area * u.BaseRentPerSqm * 10 AS DECIMAL(18,2)),
       CAST(u.Area * u.BaseRentPerSqm * 2 AS DECIMAL(18,2)),
       N'ACTIVE', N'定期建物賃貸借契約 (5年)。', @uMall
FROM (VALUES
 (N'1-001', N'T0001', N'ライフマート サンモール立川店', 1.5),
 (N'1-002', N'T0007', N'ドラッグひまわり 立川緑町店',   2.0),
 (N'2-001', N'T0002', N'ファッションプラザ 立川店',     3.0),
 (N'2-002', N'T0006', N'ブックスひかり 立川店',         2.5),
 (N'3-001', N'T0003', N'カフェ・ド・シエル 立川店',     5.0),
 (N'4-001', N'T0004', N'メガシネマ立川',                4.0),
 (N'4-002', N'T0005', N'スポーツクラブNEXT 立川',       0.0)
) AS v(UnitCode, PartnerCode, ShopName, SalesRatePct)
INNER JOIN dbo.m_mall_unit u ON u.UnitCode = v.UnitCode
INNER JOIN dbo.m_mall mm     ON mm.MallId = u.MallId AND mm.MallCode = N'MALL01'
INNER JOIN dbo.m_partner p   ON p.PartnerCode = v.PartnerCode;

/* 川越 : 開業前の内定分 */
INSERT INTO dbo.t_tenant_contract (ContractNo, UnitId, PartnerId, ShopName, ContractDate, StartDate, EndDate, BaseRent, CommonFee, SalesRatePct, MinGuaranteeRent, DepositAmount, KeyMoney, Status, Remarks, CreatedBy)
SELECT N'TC-2026-' + RIGHT(N'00' + CAST(ROW_NUMBER() OVER (ORDER BY u.UnitId) AS NVARCHAR(3)), 3),
       u.UnitId, p.PartnerId, v.ShopName,
       DATEADD(MONTH, -2, @today), DATEADD(MONTH, 14, @today), DATEADD(MONTH, 74, @today),
       CAST(u.Area * u.BaseRentPerSqm AS DECIMAL(18,2)),
       CAST(u.Area * 1600 AS DECIMAL(18,2)),
       v.SalesRatePct,
       CAST(u.Area * u.BaseRentPerSqm * 0.9 AS DECIMAL(18,2)),
       CAST(u.Area * u.BaseRentPerSqm * 10 AS DECIMAL(18,2)),
       CAST(u.Area * u.BaseRentPerSqm * 2 AS DECIMAL(18,2)),
       v.Status, N'開業前の契約。内装工事区分は B 工事。', @uMall
FROM (VALUES
 (N'1-001', N'T0001', N'ライフマート グリーンモール川越店', 1.5, N'APPROVED'),
 (N'2-001', N'T0002', N'ファッションプラザ 川越店',         3.0, N'APPROVED'),
 (N'3-001', N'T0008', N'キッズランド 川越店',               2.0, N'PENDING')
) AS v(UnitCode, PartnerCode, ShopName, SalesRatePct, Status)
INNER JOIN dbo.m_mall_unit u ON u.UnitCode = v.UnitCode
INNER JOIN dbo.m_mall mm     ON mm.MallId = u.MallId AND mm.MallCode = N'MALL02'
INNER JOIN dbo.m_partner p   ON p.PartnerCode = v.PartnerCode;

/* 契約のある区画を入居中にする */
UPDATE u SET Status = N'OCCUPIED'
FROM dbo.m_mall_unit u
WHERE EXISTS (SELECT 1 FROM dbo.t_tenant_contract tc WHERE tc.UnitId = u.UnitId AND tc.Status = N'ACTIVE');
UPDATE u SET Status = N'RESERVED'
FROM dbo.m_mall_unit u
WHERE u.Status = N'VACANT'
  AND EXISTS (SELECT 1 FROM dbo.t_tenant_contract tc WHERE tc.UnitId = u.UnitId AND tc.Status IN (N'APPROVED', N'PENDING'));
GO

/* テナント売上報告 (直近 6 か月) */
DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);
INSERT INTO dbo.t_tenant_sales (TenantContractId, SalesYm, SalesAmount, ReportedDate, RentAmount, Note)
SELECT tc.TenantContractId,
       FORMAT(DATEADD(MONTH, -m.N, @today), N'yyyyMM'),
       CAST(tc.BaseRent * (12 + (m.N % 4)) AS DECIMAL(18,2)),
       DATEADD(DAY, 10, EOMONTH(DATEADD(MONTH, -m.N, @today))),
       /* 固定賃料と歩合賃料 (売上 × 歩合率) の高い方 */
       CASE WHEN tc.SalesRatePct > 0
                 AND CAST(tc.BaseRent * (12 + (m.N % 4)) * tc.SalesRatePct / 100 AS DECIMAL(18,2)) > tc.BaseRent
            THEN CAST(tc.BaseRent * (12 + (m.N % 4)) * tc.SalesRatePct / 100 AS DECIMAL(18,2))
            ELSE tc.BaseRent END,
       N''
FROM dbo.t_tenant_contract tc
CROSS JOIN (VALUES (1),(2),(3),(4),(5),(6)) AS m(N)
WHERE tc.Status = N'ACTIVE';
GO

/*====================================================================
 * ③ 賃貸事業
 *==================================================================*/
DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);
DECLARE @uChintai INT = (SELECT UserId FROM dbo.m_user WHERE LoginId = N'chintai');

INSERT INTO dbo.m_rental_building (BuildingCode, BuildingName, Address, BuildingType, StructureName, BuiltYear, RoomCount, OwnerPartnerId, ManageType, ManagerUserId)
SELECT v.BuildingCode, v.BuildingName, v.Address, v.BuildingType, v.StructureName, v.BuiltYear, v.RoomCount,
       (SELECT PartnerId FROM dbo.m_partner WHERE PartnerCode = v.OwnerCode), v.ManageType, @uChintai
FROM (VALUES
 (N'BLD001', N'メゾン立川曙',       N'東京都立川市曙町2-10-1',  N'APARTMENT', N'軽量鉄骨', 2016, 12, NULL,    N'OWNED'),
 (N'BLD002', N'グランコート国立',   N'東京都国立市東2-5-8',     N'MANSION',   N'RC',       2019, 15, NULL,    N'OWNED'),
 (N'BLD003', N'サンハイツ所沢',     N'埼玉県所沢市日吉町2-4-6', N'APARTMENT', N'木造',     2012,  8, N'O0001', N'SUBLEASE'),
 (N'BLD004', N'パークレジデンス川越', N'埼玉県川越市新宿町2-1-3', N'MANSION',  N'RC',       2022, 10, N'O0002', N'MANAGE')
) AS v(BuildingCode, BuildingName, Address, BuildingType, StructureName, BuiltYear, RoomCount, OwnerCode, ManageType);

/* 部屋 : 建物ごとに RoomCount 室を生成 */
WITH nums AS (
    SELECT TOP (20) ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS N
    FROM sys.all_objects
)
INSERT INTO dbo.m_rental_room (BuildingId, RoomNo, FloorPlan, Area, FloorNo, Rent, CommonFee, ParkingFee, DepositMonths, KeyMoneyMonths, Status, Remarks)
SELECT b.BuildingId,
       CAST(((n.N - 1) / 4 + 1) AS NVARCHAR(2)) + RIGHT(N'0' + CAST(((n.N - 1) % 4 + 1) AS NVARCHAR(2)), 2),
       CASE WHEN n.N % 3 = 0 THEN N'2LDK' WHEN n.N % 3 = 1 THEN N'1LDK' ELSE N'1K' END,
       CASE WHEN n.N % 3 = 0 THEN 55.20 WHEN n.N % 3 = 1 THEN 42.50 ELSE 26.40 END,
       (n.N - 1) / 4 + 1,
       CASE b.BuildingCode
            WHEN N'BLD001' THEN CASE WHEN n.N % 3 = 0 THEN 128000 WHEN n.N % 3 = 1 THEN 98000 ELSE 72000 END
            WHEN N'BLD002' THEN CASE WHEN n.N % 3 = 0 THEN 158000 WHEN n.N % 3 = 1 THEN 122000 ELSE 88000 END
            WHEN N'BLD003' THEN CASE WHEN n.N % 3 = 0 THEN 96000  WHEN n.N % 3 = 1 THEN 74000  ELSE 58000 END
            ELSE                CASE WHEN n.N % 3 = 0 THEN 142000 WHEN n.N % 3 = 1 THEN 112000 ELSE 82000 END
       END,
       CASE WHEN b.BuildingType = N'MANSION' THEN 8000 ELSE 5000 END,
       CASE WHEN n.N % 4 = 1 THEN 15000 ELSE 0 END,
       1, 1, N'VACANT', N''
FROM dbo.m_rental_building b
INNER JOIN nums n ON n.N <= b.RoomCount;
GO

/* 入居申込 → 賃貸借契約 */
DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);
DECLARE @uChintai INT = (SELECT UserId FROM dbo.m_user WHERE LoginId = N'chintai');
DECLARE @guarantor INT = (SELECT PartnerId FROM dbo.m_partner WHERE PartnerCode = N'B0004');

/* 各建物の先頭から 7〜8 割を入居中にする */
;WITH ranked AS (
    SELECT r.RoomId, r.BuildingId, r.Rent, r.CommonFee, r.ParkingFee,
           ROW_NUMBER() OVER (PARTITION BY r.BuildingId ORDER BY r.RoomId) AS Rn,
           COUNT(*)    OVER (PARTITION BY r.BuildingId)                    AS Cnt
    FROM dbo.m_rental_room r
)
SELECT RoomId, Rn, Cnt,
       ROW_NUMBER() OVER (ORDER BY RoomId) AS Seq
INTO #occupy
FROM ranked
WHERE Rn <= CAST(Cnt * 0.8 AS INT);

INSERT INTO dbo.t_rental_application (ApplicationNo, RoomId, ApplicantName, ApplicantKana, Tel, Email, Occupation, AnnualIncome, GuarantorName, GuaranteeCompanyId, ApplicationDate, DesiredMoveIn, ScreeningResult, ScreeningDate, ScreeningNote, StaffUserId)
SELECT N'RA-2026-' + RIGHT(N'00' + CAST(o.Seq AS NVARCHAR(3)), 3),
       o.RoomId,
       N'入居者' + CAST(o.Seq AS NVARCHAR(3)) + N' 様',
       N'ニュウキョシャ',
       N'090-0000-' + RIGHT(N'000' + CAST(o.Seq AS NVARCHAR(4)), 4),
       N'tenant' + CAST(o.Seq AS NVARCHAR(3)) + N'@example.com',
       CASE o.Seq % 4 WHEN 0 THEN N'会社員' WHEN 1 THEN N'公務員' WHEN 2 THEN N'自営業' ELSE N'会社役員' END,
       3200000 + (o.Seq * 180000),
       N'保証会社利用', @guarantor,
       DATEADD(MONTH, -(o.Seq % 24) - 1, @today),
       DATEADD(MONTH, -(o.Seq % 24), @today),
       N'PASSED', DATEADD(MONTH, -(o.Seq % 24) - 1, @today), N'保証会社の審査を通過。', @uChintai
FROM #occupy o;

/* 審査待ち・否決の申込も少し入れる */
INSERT INTO dbo.t_rental_application (ApplicationNo, RoomId, ApplicantName, ApplicantKana, Tel, Email, Occupation, AnnualIncome, GuarantorName, GuaranteeCompanyId, ApplicationDate, DesiredMoveIn, ScreeningResult, ScreeningDate, ScreeningNote, StaffUserId)
SELECT TOP (3)
       N'RA-2026-9' + RIGHT(N'00' + CAST(ROW_NUMBER() OVER (ORDER BY r.RoomId) AS NVARCHAR(3)), 2),
       r.RoomId,
       N'申込者' + CAST(ROW_NUMBER() OVER (ORDER BY r.RoomId) AS NVARCHAR(3)) + N' 様',
       N'モウシコミシャ', N'090-1111-2222', N'apply@example.com', N'会社員', 4200000,
       N'保証会社利用', @guarantor,
       DATEADD(DAY, -10, @today), DATEADD(MONTH, 1, @today),
       CASE ROW_NUMBER() OVER (ORDER BY r.RoomId) WHEN 3 THEN N'REJECTED' ELSE N'PENDING' END,
       CASE ROW_NUMBER() OVER (ORDER BY r.RoomId) WHEN 3 THEN DATEADD(DAY, -5, @today) ELSE NULL END,
       CASE ROW_NUMBER() OVER (ORDER BY r.RoomId) WHEN 3 THEN N'収入に対する家賃負担率が基準超過。' ELSE N'保証会社の審査中。' END,
       @uChintai
FROM dbo.m_rental_room r
WHERE NOT EXISTS (SELECT 1 FROM #occupy o WHERE o.RoomId = r.RoomId)
ORDER BY r.RoomId;

/* 入居者を取引先へ登録し、契約を作る */
INSERT INTO dbo.m_partner (PartnerCode, PartnerName, PartnerKana, PartnerType, IsIndividual, Tel, Email, ClosingDay, PaymentMonths, PaymentDay)
SELECT N'R' + RIGHT(N'0000' + CAST(a.ApplicationId AS NVARCHAR(5)), 4),
       a.ApplicantName, a.ApplicantKana, N'CUSTOMER', 1, a.Tel, a.Email, 31, 0, 27
FROM dbo.t_rental_application a
WHERE a.ScreeningResult = N'PASSED';

INSERT INTO dbo.t_lease_contract (ContractNo, RoomId, ApplicationId, PartnerId, ContractDate, StartDate, EndDate, ContractMonths, Rent, CommonFee, ParkingFee, DepositAmount, KeyMoney, PaymentDay, RenewalCount, Status, StaffUserId, Remarks, CreatedBy)
SELECT N'LC-2026-' + RIGHT(N'00' + CAST(ROW_NUMBER() OVER (ORDER BY a.ApplicationId) AS NVARCHAR(3)), 3),
       a.RoomId, a.ApplicationId, p.PartnerId,
       a.ApplicationDate, a.DesiredMoveIn, DATEADD(MONTH, 24, a.DesiredMoveIn), 24,
       r.Rent, r.CommonFee, r.ParkingFee,
       r.Rent * r.DepositMonths, r.Rent * r.KeyMoneyMonths, 27, 0,
       N'ACTIVE', @uChintai, N'普通借家契約 (2年)。', @uChintai
FROM dbo.t_rental_application a
INNER JOIN dbo.m_rental_room r ON r.RoomId = a.RoomId
INNER JOIN dbo.m_partner p     ON p.PartnerCode = N'R' + RIGHT(N'0000' + CAST(a.ApplicationId AS NVARCHAR(5)), 4)
WHERE a.ScreeningResult = N'PASSED';

UPDATE r SET Status = N'OCCUPIED'
FROM dbo.m_rental_room r
WHERE EXISTS (SELECT 1 FROM dbo.t_lease_contract lc WHERE lc.RoomId = r.RoomId AND lc.Status = N'ACTIVE');

DROP TABLE #occupy;
GO

/* 解約 1 件 (精算中) */
DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);
DECLARE @uChintai INT = (SELECT UserId FROM dbo.m_user WHERE LoginId = N'chintai');

INSERT INTO dbo.t_lease_termination (LeaseId, NoticeDate, MoveOutDate, Reason, DepositAmount, RestorationCost, UnpaidAmount, RefundAmount, SettledDate, Status, StaffUserId, Remarks)
SELECT TOP (1) lc.LeaseId, DATEADD(DAY, -25, @today), DATEADD(DAY, 5, @today),
       N'転勤のため', lc.DepositAmount, 68000, 0, lc.DepositAmount - 68000, NULL, N'NOTICE', @uChintai,
       N'原状回復の見積は通常損耗を除いた金額。立会いは退去日に実施予定。'
FROM dbo.t_lease_contract lc
ORDER BY lc.LeaseId DESC;
GO

/*====================================================================
 * ④ 高齢者施設管理事業
 *==================================================================*/
DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);
DECLARE @uKaigo INT = (SELECT UserId FROM dbo.m_user WHERE LoginId = N'kaigo');

INSERT INTO dbo.m_care_facility (FacilityCode, FacilityName, FacilityType, Address, Tel, OpenDate, Capacity, StaffCount, LicenseNo, ManagerUserId)
SELECT N'FAC001', N'サンライズ立川 (サービス付き高齢者向け住宅)', N'SERVICED',
       N'東京都立川市栄町4-12-1', N'042-600-1111', DATEADD(MONTH, -48, @today), 40, 22, N'1370100001', @uKaigo
UNION ALL
SELECT N'FAC002', N'ひだまりの郷川越 (介護付有料老人ホーム)', N'PAID_NURSING',
       N'埼玉県川越市脇田本町3-8-2', N'049-600-2222', DATEADD(MONTH, -30, @today), 30, 26, N'1170200002', @uKaigo;

/* 居室 */
WITH nums AS (
    SELECT TOP (40) ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS N
    FROM sys.all_objects
)
INSERT INTO dbo.m_care_room (FacilityId, RoomNo, RoomType, FloorNo, Area, Rent, CommonFee, MealFee, Status)
SELECT f.FacilityId,
       CAST(((n.N - 1) / 10 + 1) AS NVARCHAR(2)) + RIGHT(N'0' + CAST(((n.N - 1) % 10 + 1) AS NVARCHAR(2)), 2),
       CASE WHEN n.N % 10 = 0 THEN N'COUPLE' ELSE N'SINGLE' END,
       (n.N - 1) / 10 + 1,
       CASE WHEN n.N % 10 = 0 THEN 36.00 ELSE 18.50 END,
       CASE f.FacilityCode WHEN N'FAC001' THEN CASE WHEN n.N % 10 = 0 THEN 128000 ELSE 86000 END
                           ELSE                CASE WHEN n.N % 10 = 0 THEN 148000 ELSE 98000 END END,
       CASE f.FacilityCode WHEN N'FAC001' THEN 32000 ELSE 42000 END,
       58000,
       N'VACANT'
FROM dbo.m_care_facility f
INNER JOIN nums n ON n.N <= f.Capacity;
GO

/* 入居者と入居契約 */
DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);
DECLARE @uKaigo INT = (SELECT UserId FROM dbo.m_user WHERE LoginId = N'kaigo');

;WITH target AS (
    SELECT cr.CareRoomId, cr.Rent, cr.CommonFee, cr.MealFee,
           ROW_NUMBER() OVER (ORDER BY cr.CareRoomId) AS Seq,
           ROW_NUMBER() OVER (PARTITION BY cr.FacilityId ORDER BY cr.CareRoomId) AS Rn,
           COUNT(*) OVER (PARTITION BY cr.FacilityId) AS Cnt
    FROM dbo.m_care_room cr
)
SELECT CareRoomId, Rent, CommonFee, MealFee, Seq
INTO #careTarget
FROM target
WHERE Rn <= CAST(Cnt * 0.85 AS INT);

/* 請求先 (ご家族) を取引先に登録 */
INSERT INTO dbo.m_partner (PartnerCode, PartnerName, PartnerKana, PartnerType, IsIndividual, Tel, ClosingDay, PaymentMonths, PaymentDay)
SELECT N'K' + RIGHT(N'0000' + CAST(t.Seq AS NVARCHAR(5)), 4),
       N'ご家族' + CAST(t.Seq AS NVARCHAR(3)) + N' 様', N'ゴカゾク', N'CUSTOMER', 1,
       N'080-0000-' + RIGHT(N'000' + CAST(t.Seq AS NVARCHAR(4)), 4), 31, 1, 27
FROM #careTarget t;

INSERT INTO dbo.t_resident (ResidentNo, ResidentName, ResidentKana, Gender, BirthDate, CareLevel, InsuranceNo, CopayRate, FamilyName, FamilyTel, FamilyRelation, PartnerId, Status, Remarks)
SELECT N'RS-' + RIGHT(N'0000' + CAST(t.Seq AS NVARCHAR(5)), 4),
       N'入居者' + CAST(t.Seq AS NVARCHAR(3)) + N' 様', N'ニュウキョシャ',
       CASE WHEN t.Seq % 2 = 0 THEN N'F' ELSE N'M' END,
       DATEADD(YEAR, -(72 + (t.Seq % 18)), @today),
       CASE t.Seq % 8 WHEN 0 THEN N'SELF' WHEN 1 THEN N'SUPPORT1' WHEN 2 THEN N'SUPPORT2'
                      WHEN 3 THEN N'CARE1' WHEN 4 THEN N'CARE2' WHEN 5 THEN N'CARE3'
                      WHEN 6 THEN N'CARE4' ELSE N'CARE5' END,
       N'01' + RIGHT(N'00000000' + CAST(t.Seq AS NVARCHAR(9)), 8),
       CASE WHEN t.Seq % 10 = 0 THEN 0.30 WHEN t.Seq % 5 = 0 THEN 0.20 ELSE 0.10 END,
       N'ご家族' + CAST(t.Seq AS NVARCHAR(3)) + N' 様',
       N'080-0000-' + RIGHT(N'000' + CAST(t.Seq AS NVARCHAR(4)), 4),
       CASE t.Seq % 3 WHEN 0 THEN N'長男' WHEN 1 THEN N'長女' ELSE N'次男' END,
       (SELECT PartnerId FROM dbo.m_partner WHERE PartnerCode = N'K' + RIGHT(N'0000' + CAST(t.Seq AS NVARCHAR(5)), 4)),
       N'ACTIVE', N''
FROM #careTarget t;

INSERT INTO dbo.t_care_contract (ContractNo, ResidentId, CareRoomId, ContractDate, MoveInDate, EntranceFee, Rent, CommonFee, MealFee, Status, StaffUserId, Remarks, CreatedBy)
SELECT N'CC-2026-' + RIGHT(N'00' + CAST(t.Seq AS NVARCHAR(3)), 3),
       r.ResidentId, t.CareRoomId,
       DATEADD(MONTH, -(t.Seq % 36) - 1, @today),
       DATEADD(MONTH, -(t.Seq % 36), @today),
       CASE WHEN t.Seq % 4 = 0 THEN 300000 ELSE 0 END,
       t.Rent, t.CommonFee, t.MealFee, N'ACTIVE', @uKaigo, N'', @uKaigo
FROM #careTarget t
INNER JOIN dbo.t_resident r ON r.ResidentNo = N'RS-' + RIGHT(N'0000' + CAST(t.Seq AS NVARCHAR(5)), 4);

UPDATE cr SET Status = N'OCCUPIED'
FROM dbo.m_care_room cr
WHERE EXISTS (SELECT 1 FROM dbo.t_care_contract cc WHERE cc.CareRoomId = cr.CareRoomId AND cc.Status = N'ACTIVE');

DROP TABLE #careTarget;
GO

/* 介護サービス利用実績 (当月と前月) */
DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);
DECLARE @uKaigo INT = (SELECT UserId FROM dbo.m_user WHERE LoginId = N'kaigo');

INSERT INTO dbo.t_care_usage (CareContractId, CareServiceId, UsageDate, Quantity, Points, Amount, BillingYm, StaffUserId, Note)
SELECT cc.CareContractId, s.CareServiceId,
       DATEADD(DAY, d.N - 1, DATEFROMPARTS(YEAR(DATEADD(MONTH, -m.N, @today)), MONTH(DATEADD(MONTH, -m.N, @today)), 1)),
       1,
       s.UnitPoint,
       /* 介護保険は単位数 × 10円 × 自己負担割合、自費は単価そのまま */
       CASE WHEN s.ServiceType = N'INSURED'
            THEN CAST(s.UnitPoint * 10 * r.CopayRate AS DECIMAL(18,2))
            ELSE s.UnitPrice END,
       FORMAT(DATEADD(MONTH, -m.N, @today), N'yyyyMM'),
       @uKaigo, N''
FROM dbo.t_care_contract cc
INNER JOIN dbo.t_resident r ON r.ResidentId = cc.ResidentId
CROSS JOIN (VALUES (0),(1)) AS m(N)
CROSS JOIN (VALUES (3),(10),(17),(24)) AS d(N)
INNER JOIN dbo.m_care_service s ON s.ServiceCode IN (N'CS-BATH', N'CS-FUNC')
WHERE cc.Status = N'ACTIVE'
  AND r.CareLevel <> N'SELF';
GO

/* 職員シフト (直近 7 日) */
DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);
INSERT INTO dbo.t_staff_shift (FacilityId, ShiftDate, UserId, ShiftType, StartTime, EndTime, JobType, Note)
SELECT f.FacilityId, DATEADD(DAY, d.N, @today), u.UserId,
       CASE (d.N + u.UserId) % 4 WHEN 0 THEN N'NIGHT' WHEN 1 THEN N'DAY' WHEN 2 THEN N'EVENING' ELSE N'DAY' END,
       CASE (d.N + u.UserId) % 4 WHEN 0 THEN CAST(N'16:30' AS TIME) WHEN 1 THEN CAST(N'08:30' AS TIME)
                                 WHEN 2 THEN CAST(N'12:00' AS TIME) ELSE CAST(N'08:30' AS TIME) END,
       CASE (d.N + u.UserId) % 4 WHEN 0 THEN CAST(N'09:30' AS TIME) WHEN 1 THEN CAST(N'17:30' AS TIME)
                                 WHEN 2 THEN CAST(N'21:00' AS TIME) ELSE CAST(N'17:30' AS TIME) END,
       CASE u.UserId % 3 WHEN 0 THEN N'介護職員' WHEN 1 THEN N'看護職員' ELSE N'生活相談員' END,
       N''
FROM dbo.m_care_facility f
CROSS JOIN (VALUES (-3),(-2),(-1),(0),(1),(2),(3)) AS d(N)
CROSS JOIN (SELECT UserId FROM dbo.m_user WHERE LoginId IN (N'kaigo', N'after', N'chintai')) AS u;
GO

/*====================================================================
 * ⑤ アフター定期メンテナンス事業
 *==================================================================*/

/* 保証 : 引渡し物件すべてに標準の保証を付与 */
INSERT INTO dbo.t_warranty (PropertyId, WarrantyTypeId, StartDate, EndDate, CertificateNo, InsurerName, Note)
SELECT p.PropertyId, w.WarrantyTypeId, p.DeliveryDate,
       DATEADD(MONTH, w.WarrantyMonths, p.DeliveryDate),
       N'W-' + RIGHT(p.PropertyNo, 8) + N'-' + w.WarrantyCode,
       CASE WHEN w.IsStatutory = 1 THEN N'住宅保証機構 (デモ)' ELSE NULL END,
       N''
FROM dbo.t_delivered_property p
CROSS JOIN dbo.m_warranty_type w;
GO

/* 定期点検 : 引渡し日 + 経過月で予定を生成。過去分は実施済みにする。 */
DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);
DECLARE @uAfter INT = (SELECT UserId FROM dbo.m_user WHERE LoginId = N'after');

INSERT INTO dbo.t_inspection (InspectionNo, PropertyId, PlanId, ScheduledDate, ActualDate, StaffUserId, Status, ResultSummary, DefectFound, FeeAmount)
SELECT N'INS-' + p.PropertyNo + N'-' + pl.PlanCode,
       p.PropertyId, pl.PlanId,
       DATEADD(MONTH, pl.ElapsedMonths, p.DeliveryDate),
       /* 予定日が 30 日以上前なら実施済みとする */
       CASE WHEN DATEADD(MONTH, pl.ElapsedMonths, p.DeliveryDate) < DATEADD(DAY, -30, @today)
            THEN DATEADD(DAY, 2, DATEADD(MONTH, pl.ElapsedMonths, p.DeliveryDate)) ELSE NULL END,
       @uAfter,
       CASE WHEN DATEADD(MONTH, pl.ElapsedMonths, p.DeliveryDate) < DATEADD(DAY, -30, @today) THEN N'DONE'
            WHEN DATEADD(MONTH, pl.ElapsedMonths, p.DeliveryDate) < @today                    THEN N'CONTACTED'
            ELSE N'SCHEDULED' END,
       CASE WHEN DATEADD(MONTH, pl.ElapsedMonths, p.DeliveryDate) < DATEADD(DAY, -30, @today)
            THEN N'指摘事項は是正済。次回点検のご案内を送付。' ELSE NULL END,
       CASE WHEN DATEADD(MONTH, pl.ElapsedMonths, p.DeliveryDate) < DATEADD(DAY, -30, @today)
             AND pl.ElapsedMonths IN (12, 24) THEN 1 ELSE 0 END,
       CASE WHEN pl.IsFree = 1 THEN 0 ELSE pl.StandardFee END
FROM dbo.t_delivered_property p
CROSS JOIN dbo.m_inspection_plan pl
WHERE pl.IsActive = 1
  /* 引渡しから 10 年を超える先の予定までは作らない */
  AND DATEADD(MONTH, pl.ElapsedMonths, p.DeliveryDate) <= DATEADD(YEAR, 11, p.DeliveryDate);

/* 実施済み点検の点検項目 */
INSERT INTO dbo.t_inspection_item (InspectionId, LineNumber, PartName, CheckResult, Note)
SELECT i.InspectionId, v.LineNumber, v.PartName,
       CASE WHEN i.DefectFound > 0 AND v.LineNumber = 4 THEN N'NG' ELSE N'OK' END,
       CASE WHEN i.DefectFound > 0 AND v.LineNumber = 4 THEN N'クロスの継ぎ目に隙間。補修対象。' ELSE N'' END
FROM dbo.t_inspection i
CROSS JOIN (VALUES
 (1, N'基礎・構造'), (2, N'外壁・屋根'), (3, N'床・建具'),
 (4, N'内装仕上げ'), (5, N'給排水設備'), (6, N'電気設備'), (7, N'防蟻')
) AS v(LineNumber, PartName)
WHERE i.Status = N'DONE';
GO

/* 不具合受付と補修工事 */
DECLARE @today DATE = CAST(SYSDATETIME() AS DATE);
DECLARE @uAfter INT = (SELECT UserId FROM dbo.m_user WHERE LoginId = N'after');

/* 点検由来の不具合 */
INSERT INTO dbo.t_defect (DefectNo, PropertyId, InspectionId, ReceivedDate, ReceivedBy, ReceiveType, PartName, Description, Severity, IsWarranty, WarrantyTypeId, Status, ChargeUserId, DueDate, ClosedDate, Remarks)
SELECT N'DF-' + i.InspectionNo,
       i.PropertyId, i.InspectionId, i.ActualDate, @uAfter, N'INSPECTION', N'内装仕上げ',
       N'定期点検にて、リビング壁面クロスの継ぎ目に隙間を確認。下地の乾燥収縮によるものと判断。',
       N'LOW', 1,
       (SELECT WarrantyTypeId FROM dbo.m_warranty_type WHERE WarrantyCode = N'W-FINISH'),
       N'DONE', @uAfter, DATEADD(DAY, 30, i.ActualDate), DATEADD(DAY, 21, i.ActualDate),
       N'保証範囲内のため無償対応。'
FROM dbo.t_inspection i
WHERE i.DefectFound > 0;

/* 顧客申告の不具合 (対応中のものを含む) */
INSERT INTO dbo.t_defect (DefectNo, PropertyId, ReceivedDate, ReceivedBy, ReceiveType, PartName, Description, Severity, IsWarranty, WarrantyTypeId, Status, ChargeUserId, DueDate, Remarks)
SELECT N'DF-CALL-' + RIGHT(N'000' + CAST(v.Seq AS NVARCHAR(4)), 4),
       p.PropertyId, DATEADD(DAY, v.ReceivedDays, @today), @uAfter, v.ReceiveType, v.PartName,
       v.Description, v.Severity, v.IsWarranty,
       (SELECT WarrantyTypeId FROM dbo.m_warranty_type WHERE WarrantyCode = v.WarrantyCode),
       v.Status, @uAfter, DATEADD(DAY, v.DueDays, @today), v.Remarks
FROM (VALUES
 (1, N'PR-2019-0101', -12, N'CALL', N'給排水設備', N'浴室の混合水栓から水が止まりにくい。カートリッジの劣化と思われる。', N'MIDDLE', 0, N'W-EQUIP',   N'REPAIRING', 18, N'設備保証 (2年) は終了しているため有償見込み。'),
 (2, N'PR-2021-0103',  -8, N'WEB',  N'外壁・屋根',  N'2階北面の外壁にひび割れ (幅0.3mm程度) を発見したとの申告。', N'HIGH',   1, N'W-RAIN',    N'SURVEY',    22, N'雨水浸入の恐れがあるため、構造担当と現地調査を実施予定。'),
 (3, N'PR-2022-0104',  -5, N'CALL', N'内装仕上げ',  N'和室の襖が開閉しにくい。', N'LOW',    0, N'W-FINISH', N'RECEIVED',  25, N'引渡しから4年経過。経年変化の可能性が高い。'),
 (4, N'PR-2024-0106',  -3, N'WEB',  N'電気設備',    N'玄関の人感センサーライトが点灯しない。', N'MIDDLE', 1, N'W-EQUIP', N'REPAIRING', 11, N'メーカー保証の範囲内。'),
 (5, N'PR-2025-0107',  -2, N'CALL', N'床・建具',    N'2階洋室の床鳴りが気になる。', N'MIDDLE', 1, N'W-STRUCT', N'SURVEY',   28, N'引渡しから1年2か月。構造保証の範囲で調査。'),
 (6, N'PR-2026-0109',  -1, N'VISIT',N'給排水設備',  N'キッチン下の配管接続部にわずかな滲み。', N'HIGH',  1, N'W-EQUIP',  N'RECEIVED',  6, N'緊急対応として翌営業日に訪問予定。')
) AS v(Seq, PropertyNo, ReceivedDays, ReceiveType, PartName, Description, Severity, IsWarranty, WarrantyCode, Status, DueDays, Remarks)
INNER JOIN dbo.t_delivered_property p ON p.PropertyNo = v.PropertyNo;

/* 補修工事 */
INSERT INTO dbo.t_repair_order (RepairNo, DefectId, PropertyId, OrderDate, SubconId, Description, PlannedDate, CompletedDate, IsChargeable, EstimateAmount, CostAmount, BillingAmount, Status, ChargeUserId, Remarks, CreatedBy)
SELECT N'RP-' + RIGHT(N'0000' + CAST(ROW_NUMBER() OVER (ORDER BY d.DefectId) AS NVARCHAR(5)), 4),
       d.DefectId, d.PropertyId, DATEADD(DAY, 2, d.ReceivedDate),
       (SELECT PartnerId FROM dbo.m_partner WHERE PartnerCode = N'S0009'),
       N'【' + d.PartName + N'】' + LEFT(d.Description, 60),
       DATEADD(DAY, 10, d.ReceivedDate),
       CASE WHEN d.Status = N'DONE' THEN d.ClosedDate ELSE NULL END,
       CASE WHEN d.IsWarranty = 1 THEN 0 ELSE 1 END,
       CASE WHEN d.IsWarranty = 1 THEN 0 ELSE 48000 END,
       CASE WHEN d.Severity = N'HIGH' THEN 86000 WHEN d.Severity = N'MIDDLE' THEN 42000 ELSE 18000 END,
       CASE WHEN d.IsWarranty = 1 THEN 0 ELSE 52800 END,
       CASE d.Status WHEN N'DONE' THEN N'COMPLETED' WHEN N'REPAIRING' THEN N'WORKING'
                     WHEN N'SURVEY' THEN N'APPROVED' ELSE N'DRAFT' END,
       d.ChargeUserId,
       CASE WHEN d.IsWarranty = 1 THEN N'保証範囲内のため無償。' ELSE N'有償。事前にお客様の承諾を取得。' END,
       d.ChargeUserId
FROM dbo.t_defect d
WHERE d.Status IN (N'DONE', N'REPAIRING', N'SURVEY');

/* 補修工事の外注原価 */
INSERT INTO dbo.t_cost_actual (CostNo, CostDate, SegmentCode, RepairOrderId, CostType, SupplierId, Description, Amount, TaxAmount, CreatedBy)
SELECT N'CST-' + RIGHT(ro.RepairNo, 12), ISNULL(ro.CompletedDate, ro.PlannedDate), N'05',
       ro.RepairOrderId, N'OUTSOURCE', ro.SubconId, ro.Description, ro.CostAmount,
       CAST(ro.CostAmount * 0.10 AS DECIMAL(18,2)), ro.CreatedBy
FROM dbo.t_repair_order ro
WHERE ro.Status IN (N'COMPLETED', N'WORKING') AND ro.CostAmount > 0;
GO

/*====================================================================
 * 採番の初期値
 *
 * デモデータの伝票番号は直接書いているため、このままだと
 * アプリが最初に払い出す番号 (PREFIX-年-001) が既存と衝突する。
 * 「PREFIX-年-連番」の形をした番号を走査して、連番の最大値を登録しておく。
 *==================================================================*/
;WITH used AS (
    SELECT N'SC'  AS Prefix, ContractNo     AS DocNo FROM dbo.t_sales_contract
    UNION ALL SELECT N'LND', LandNo                  FROM dbo.t_land_acquisition
    UNION ALL SELECT N'LOT', LotNo                   FROM dbo.t_house_lot
    UNION ALL SELECT N'LD',  LeadNo                  FROM dbo.t_lead
    UNION ALL SELECT N'CON', ConstructionNo          FROM dbo.t_construction
    UNION ALL SELECT N'BGT', BudgetNo                FROM dbo.t_budget
    UNION ALL SELECT N'PO',  OrderNo                 FROM dbo.t_purchase_order
    UNION ALL SELECT N'CST', CostNo                  FROM dbo.t_cost_actual
    UNION ALL SELECT N'HO',  HandoverNo              FROM dbo.t_handover
    UNION ALL SELECT N'DEV', ProjectNo               FROM dbo.t_dev_project
    UNION ALL SELECT N'TC',  ContractNo              FROM dbo.t_tenant_contract
    UNION ALL SELECT N'RA',  ApplicationNo           FROM dbo.t_rental_application
    UNION ALL SELECT N'LC',  ContractNo              FROM dbo.t_lease_contract
    UNION ALL SELECT N'RS',  ResidentNo              FROM dbo.t_resident
    UNION ALL SELECT N'CC',  ContractNo              FROM dbo.t_care_contract
    UNION ALL SELECT N'PR',  PropertyNo              FROM dbo.t_delivered_property
    UNION ALL SELECT N'INS', InspectionNo            FROM dbo.t_inspection
    UNION ALL SELECT N'DF',  DefectNo                FROM dbo.t_defect
    UNION ALL SELECT N'RP',  RepairNo                FROM dbo.t_repair_order
),
parsed AS (
    SELECT Prefix,
           SUBSTRING(DocNo, LEN(Prefix) + 2, 4)                    AS Yr,
           TRY_CAST(SUBSTRING(DocNo, LEN(Prefix) + 7, 10) AS INT)  AS Seq
    FROM used
    WHERE DocNo LIKE Prefix + N'-[0-9][0-9][0-9][0-9]-%'
)
INSERT INTO dbo.t_number_sequence (SequenceKey, LastNumber)
SELECT Prefix + N'-' + Yr, MAX(Seq)
FROM parsed
WHERE Seq IS NOT NULL
GROUP BY Prefix, Yr;
GO

PRINT N'03_demo_seed.sql : 完了';
GO
