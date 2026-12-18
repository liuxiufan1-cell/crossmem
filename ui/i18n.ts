export type Locale = 'zh' | 'en' | 'ja';

export interface UiDict {
  navTasks: string;
  refreshTasks: string;
  heroTitle: string;
  modeInit: string;
  modeMcp: string;
  modeWeb: string;
  dirtyBadge: string;
  btnDoctor: string;
  btnRebuild: string;
  btnSave: string;
  statVault: string;
  statIndex: string;
  statCloud: string;
  statArchive: string;
  checking: string;
  vaultReady: string;
  vaultMissing: string;
  indexReady: string;
  indexMissing: string;
  cloudOn: string;
  cloudOff: string;
  archiveOnPrefix: string;
  archiveOff: string;
  navVault: string;
  navCloud: string;
  navArchive: string;
  navClients: string;
  navUpdate: string;
  secVaultTitle: string;
  secVaultDesc: string;
  lblVaultDir: string;
  lblStateDir: string;
  lblPreset: string;
  optPresetDefault: string;
  optPresetDev: string;
  optPresetLang: string;
  zoneAiTitle: string;
  lblKnowledge: string;
  lblInbox: string;
  zoneHumanTitle: string;
  lblHandbooks: string;
  lblNotes: string;
  lblProjects: string;
  lblStudy: string;
  secCloudTitle: string;
  secCloudDesc: string;
  btnTestConn: string;
  lblProvider: string;
  optCloudNone: string;
  optCloudSupabase: string;
  lblSecretName: string;
  lblCloudToken: string;
  hintSecretLocal: string;
  phCloudToken: string;
  btnEncryptSave: string;
  secretSaved: string;
  secretMissing: string;
  unknown: string;
  cloudSecurityNote: string;
  secArchiveTitle: string;
  secArchiveDesc: string;
  lblArchiveMethod: string;
  optArchiveNone: string;
  optArchiveLocal: string;
  optArchiveGdrive: string;
  optArchiveWebdav: string;
  optArchiveS3: string;
  lblLocalArchiveDir: string;
  lblOptional: string;
  lblGdriveJson: string;
  hintGdriveJson: string;
  phGdriveJson: string;
  lblWebdavSecret: string;
  hintLocalEncrypted: string;
  phWebdavSecret: string;
  lblS3Secret: string;
  hintS3Secret: string;
  secClientsTitle: string;
  secClientsDesc: string;
  btnApplyClients: string;
  cliAgyDesc: string;
  cliClaudeDesc: string;
  cliCodexDesc: string;
  diagHeading: string;
  diagEmpty: string;
  secUpdateTitle: string;
  secUpdateDesc: string;
  btnCheckUpdate: string;
  btnApplyUpdate: string;
  linkReleaseNotes: string;
  lblUpdateEnabled: string;
  hintUpdateEnabled: string;
  lblUpdateAutoApply: string;
  hintUpdateAutoApply: string;
  lblUpdateInterval: string;
  lblUpdateRepo: string;
  updateUpToDate: string;
  updateAvailablePrefix: string;
  updateBackup: string;
  updateBusy: string;
  updateDirtyWarn: string;
  errMcpStale: string;
  updateNotGitRepo: string;
  updatePullFailed: string;
  updateInstallRolledBack: string;
  updateBuildRolledBack: string;
  updateCheckFailedPrefix: string;
  formatUpdateAvailable: (latest: string, current: string) => string;
  formatUpdateDone: (prev: string, next: string) => string;
  footer: string;
  toastSaved: string;
  toastDoctorOk: string;
  toastDoctorWarn: string;
  toastSelectClient: string;
  toastLoadErr: string;
  toastOpErr: string;
  secretLabelCloud: string;
  secretLabelGdrive: string;
  secretLabelWebdav: string;
  secretLabelS3: string;
  msgEnterSecretPrefix: string;
  msgSecretSavedSuffix: string;
  valVaultRequired: string;
  valStateRequired: string;
  valSupabaseUrl: string;
  valSupabaseKey: string;
  valLocalDir: string;
  valWebdavUrl: string;
  valS3Req: string;
  msgCloudFail: string;
  msgArchiveFail: string;
  msgArchiveOk: string;
  msgIndexDone: string;
  msgClientsApplied: string;
  formatCloudOk: (s: { knowledge?: number; asked?: number; messages?: number; pending?: number }) => string;
  formatLocalArchiveReady: (path: string) => string;
  formatIndexDone: (docCount: number, convTurnCount: number, elapsedMs: number) => string;
  formatClientsApplied: (list: string[]) => string;
  providerLabels: Record<string, string>;
}

export const I18N: Record<Locale, UiDict> = {
  zh: {
    navTasks: "任务卡", refreshTasks: "刷新进度",
    heroTitle: 'CrossMem 设置中心',
    modeInit: '初始化中…',
    modeMcp: 'MCP App 内嵌模式',
    modeWeb: '本地 Web 设置中心',
    dirtyBadge: '有未保存修改',
    btnDoctor: '一键体检',
    btnRebuild: '重建索引',
    btnSave: '保存配置',
    statVault: 'Obsidian 知识库',
    statIndex: '本地全文索引',
    statCloud: '云端数据库',
    statArchive: '冷归档网盘',
    checking: '检测中',
    vaultReady: 'Obsidian 已就绪',
    vaultMissing: 'Vault 未创建',
    indexReady: 'FTS5 索引已就绪',
    indexMissing: '索引未建立',
    cloudOn: 'Supabase 已启用',
    cloudOff: '纯本地模式',
    archiveOnPrefix: '冷归档: ',
    archiveOff: '冷归档未启用',
    navVault: '知识库路径',
    navCloud: '云端数据库',
    navArchive: '冷归档网盘',
    navClients: '客户端与诊断',
    navUpdate: '版本与更新',
    secVaultTitle: 'Obsidian 知识库与双分区',
    secVaultDesc: '本地热层：笔记正文、索引与会话记忆都在这台电脑上',
    lblVaultDir: 'Obsidian 仓库目录',
    lblStateDir: '运行状态与索引目录',
    lblPreset: '同义词预设',
    optPresetDefault: '通用 default',
    optPresetDev: '编程开发 developer',
    optPresetLang: '语言学习 language-learner',
    zoneAiTitle: 'AI 专用区（可在 Obsidian 中折叠）',
    lblKnowledge: '原子知识卡',
    lblInbox: '待整理收件箱',
    zoneHumanTitle: '我的空间（人类阅读与书写）',
    lblHandbooks: '领域总结手册',
    lblNotes: '我的笔记',
    lblProjects: '项目档案',
    lblStudy: '学习追踪',
    secCloudTitle: '云端数据库',
    secCloudDesc: '温层（可选）：只同步精炼知识卡与调用统计',
    btnTestConn: '测试连接',
    lblProvider: '提供方',
    optCloudNone: '关闭 · 纯本地运行',
    optCloudSupabase: 'Supabase',
    lblSecretName: '令牌名称',
    lblCloudToken: '运行令牌',
    hintSecretLocal: '加密写入本机，永不回显',
    phCloudToken: '输入新令牌以更新',
    btnEncryptSave: '加密保存',
    secretSaved: '已加密存储',
    secretMissing: '未配置',
    unknown: '未知',
    cloudSecurityNote: '令牌通过系统级加密（Windows DPAPI）只保存在本机，界面与 AI 模型都读不到明文。',
    secArchiveTitle: '冷归档网盘',
    secArchiveDesc: '冷层（可选）：原始导出大包与全库冷备，SHA-256 校验',
    lblArchiveMethod: '归档方式',
    optArchiveNone: '关闭',
    optArchiveLocal: '本地目录 / 同步盘目录',
    optArchiveGdrive: 'Google Drive',
    optArchiveWebdav: 'WebDAV（坚果云 / Nextcloud / NAS）',
    optArchiveS3: 'S3 / Cloudflare R2',
    lblLocalArchiveDir: '本地归档目录',
    lblOptional: '可选',
    lblGdriveJson: 'OAuth 凭据 JSON',
    hintGdriveJson: 'client_id / refresh_token 等，加密存本机',
    phGdriveJson: '粘贴 Google Drive OAuth JSON',
    lblWebdavSecret: '应用密码 / Secret',
    hintLocalEncrypted: '加密存本机',
    phWebdavSecret: '输入 WebDAV 密码',
    lblS3Secret: '密钥对',
    hintS3Secret: '请填写 JSON，accessKeyId 和 secretAccessKey 均为非空字符串。',
    secClientsTitle: '客户端接入与环境诊断',
    secClientsDesc: '一键写入插件配置，修改前自动保留 .bak 备份',
    btnApplyClients: '应用到所选客户端',
    cliAgyDesc: '侧边栏内嵌设置',
    cliClaudeDesc: '本地插件 + 钩子',
    cliCodexDesc: '本地插件 + 钩子',
    diagHeading: '诊断结果',
    diagEmpty: '点击右上角「一键体检」查看详细结果',
    secUpdateTitle: '版本与自动更新',
    secUpdateDesc: '通过 GitHub Releases 检测新版本，安全 fast-forward 更新与回滚保护',
    btnCheckUpdate: '检查更新',
    btnApplyUpdate: '立即更新',
    linkReleaseNotes: '查看更新说明',
    lblUpdateEnabled: '启用自动检查更新',
    hintUpdateEnabled: '会话启动时零阻塞检查新版本',
    lblUpdateAutoApply: '发现新版本时后台自动更新',
    hintUpdateAutoApply: '仅在干净 Git 工作区自动 fast-forward',
    lblUpdateInterval: '检查间隔（小时）',
    lblUpdateRepo: '更新源仓库',
    updateUpToDate: '已是最新版本',
    updateAvailablePrefix: '发现新版本: v',
    updateBackup: '本地修改已备份，恢复标识',
    updateBusy: '更新正在进行，请稍后再试',
    updateDirtyWarn: '工作区有未提交修改，请先处理后再更新',
    errMcpStale: '当前运行的 CrossMem MCP 服务仍是旧版本，请完全重启客户端或重载 MCP 服务后再试。',
    updateNotGitRepo: '当前安装目录不是 Git 仓库，无法自动更新。',
    updatePullFailed: 'Git 拉取更新失败（仅支持 fast-forward），请检查网络或本地分支状态。',
    updateInstallRolledBack: 'npm install 安装依赖失败，已自动回滚到更新前版本。',
    updateBuildRolledBack: 'npm run build 构建失败，已自动回滚到更新前版本。',
    updateCheckFailedPrefix: '检查更新失败：',
    formatUpdateAvailable: (latest, current) => `发现新版本 v${latest}（当前 v${current}），可点击「立即更新」`,
    formatUpdateDone: (prev, next) => `已更新 v${prev} → v${next}，请重启 AI 客户端生效`,
    footer: 'CrossMem · 本地优先的共享记忆',
    toastSaved: '配置已安全保存（已保留 .bak 备份）',
    toastDoctorOk: '体检通过：所有核心项正常',
    toastDoctorWarn: '体检完成：发现需要处理的配置项',
    toastSelectClient: '请至少勾选一个客户端',
    toastLoadErr: '加载配置失败',
    toastOpErr: '操作失败',
    secretLabelCloud: '云端令牌',
    secretLabelGdrive: 'Google Drive 凭据',
    secretLabelWebdav: 'WebDAV 密钥',
    secretLabelS3: 'S3/R2 密钥',
    msgEnterSecretPrefix: '请先输入要保存的',
    msgSecretSavedSuffix: '已加密存入本机 SecretStore',
    valVaultRequired: '请先填写 Obsidian 仓库目录 (vaultDir)',
    valStateRequired: '请先填写运行状态目录 (stateDir)',
    valSupabaseUrl: '已启用 Supabase，请先填写 Project URL',
    valSupabaseKey: '已启用 Supabase，请先填写 Publishable Key',
    valLocalDir: '已启用本地归档，请先填写本地归档目录 (localDir)',
    valWebdavUrl: '已启用 WebDAV，请先填写 Base URL',
    valS3Req: '已启用 S3/R2，请先填写 Endpoint 和 Bucket',
    msgCloudFail: 'Supabase 连接失败',
    msgArchiveFail: '连接失败',
    msgArchiveOk: '连接成功',
    msgIndexDone: '索引重建完成',
    msgClientsApplied: '客户端插件配置已应用',
    formatCloudOk: (s) =>
      `Supabase 连接成功 · 知识卡 ${s.knowledge ?? 0} 条 · 提问事件 ${s.asked ?? 0} 条 · 消息 ${s.messages ?? 0} · 待处理 ${s.pending ?? 0}`,
    formatLocalArchiveReady: (p) => `本地/同步盘归档已就绪（${p}）`,
    formatIndexDone: (d, c, ms) => `索引重建完成：已索引 ${d} 篇文档、${c} 轮历史对话（耗时 ${ms}ms）`,
    formatClientsApplied: (list) => `已应用客户端配置：${list.join('、')}`,
    providerLabels: { local: '本地/同步盘归档', 'google-drive': 'Google Drive', webdav: 'WebDAV', s3: 'S3 / R2' },
  },
  en: {
    navTasks: "Tasks", refreshTasks: "Refresh tasks",
    heroTitle: 'CrossMem Settings',
    modeInit: 'Initializing…',
    modeMcp: 'MCP App Embedded',
    modeWeb: 'Local Web Settings',
    dirtyBadge: 'Unsaved changes',
    btnDoctor: 'Doctor',
    btnRebuild: 'Rebuild Index',
    btnSave: 'Save Config',
    statVault: 'Obsidian Vault',
    statIndex: 'Local FTS5 Index',
    statCloud: 'Cloud Database',
    statArchive: 'Cold Archive',
    checking: 'Checking',
    vaultReady: 'Obsidian Ready',
    vaultMissing: 'Vault Missing',
    indexReady: 'FTS5 Index Ready',
    indexMissing: 'Not Indexed',
    cloudOn: 'Supabase Enabled',
    cloudOff: 'Local-Only Mode',
    archiveOnPrefix: 'Archive: ',
    archiveOff: 'Archive Disabled',
    navVault: 'Vault & Layout',
    navCloud: 'Cloud Database',
    navArchive: 'Cold Archive',
    navClients: 'Clients & Doctor',
    navUpdate: 'Version & Updates',
    secVaultTitle: 'Obsidian Vault & Two-Zone Layout',
    secVaultDesc: 'Local hot layer: notes, FTS5 index, and session memories stay on this machine',
    lblVaultDir: 'Obsidian Vault Directory',
    lblStateDir: 'State & Index Directory',
    lblPreset: 'Synonym Preset',
    optPresetDefault: 'General (default)',
    optPresetDev: 'Developer (developer)',
    optPresetLang: 'Language Learner',
    zoneAiTitle: 'AI Zone (collapse in Obsidian sidebar)',
    lblKnowledge: 'Knowledge Cards',
    lblInbox: 'Inbox',
    zoneHumanTitle: 'Human Space (reading & personal notes)',
    lblHandbooks: 'Domain Summaries',
    lblNotes: 'My Notes',
    lblProjects: 'Projects',
    lblStudy: 'Study Tracking',
    secCloudTitle: 'Cloud Database',
    secCloudDesc: 'Warm layer (optional): syncs refined cards and usage metrics only',
    btnTestConn: 'Test Connection',
    lblProvider: 'Provider',
    optCloudNone: 'Disabled · Local-Only',
    optCloudSupabase: 'Supabase',
    lblSecretName: 'Secret Name',
    lblCloudToken: 'Runtime Token',
    hintSecretLocal: 'Encrypted locally, never echoed',
    phCloudToken: 'Enter new token to update',
    btnEncryptSave: 'Encrypt & Save',
    secretSaved: 'Encrypted & Saved',
    secretMissing: 'Not Configured',
    unknown: 'Unknown',
    cloudSecurityNote: 'Tokens are encrypted locally (Windows DPAPI) and never exposed to the UI or AI models.',
    secArchiveTitle: 'Cold Archive Drive',
    secArchiveDesc: 'Cold layer (optional): raw exports & full backups with SHA-256 verification',
    lblArchiveMethod: 'Archive Provider',
    optArchiveNone: 'Disabled',
    optArchiveLocal: 'Local / Synced Drive Folder',
    optArchiveGdrive: 'Google Drive',
    optArchiveWebdav: 'WebDAV (Nextcloud / Alist / NAS)',
    optArchiveS3: 'S3 / Cloudflare R2',
    lblLocalArchiveDir: 'Local Archive Directory',
    lblOptional: 'Optional',
    lblGdriveJson: 'OAuth Credentials JSON',
    hintGdriveJson: 'client_id / refresh_token, encrypted locally',
    phGdriveJson: 'Paste Google Drive OAuth JSON',
    lblWebdavSecret: 'App Password / Secret',
    hintLocalEncrypted: 'Encrypted locally',
    phWebdavSecret: 'Enter WebDAV password',
    lblS3Secret: 'Key Pair',
    hintS3Secret: 'Enter JSON with non-empty strings for accessKeyId and secretAccessKey.',
    secClientsTitle: 'Client Integration & Diagnostics',
    secClientsDesc: 'Apply plugin configs with automatic .bak backups',
    btnApplyClients: 'Apply to Selected Clients',
    cliAgyDesc: 'Sidebar MCP App UI',
    cliClaudeDesc: 'Local plugin + hooks',
    cliCodexDesc: 'Local plugin + hooks',
    diagHeading: 'Diagnostics',
    diagEmpty: 'Click "Doctor" above to run diagnostics',
    secUpdateTitle: 'Version & Auto-Update',
    secUpdateDesc: 'Check GitHub Releases with safe fast-forward pulls and automatic rollback',
    btnCheckUpdate: 'Check Updates',
    btnApplyUpdate: 'Update Now',
    linkReleaseNotes: 'Release Notes',
    lblUpdateEnabled: 'Enable automatic update checks',
    hintUpdateEnabled: 'Zero-blocking check on session start',
    lblUpdateAutoApply: 'Auto-apply updates in background',
    hintUpdateAutoApply: 'Fast-forward only when git working tree is clean',
    lblUpdateInterval: 'Check Interval (hours)',
    lblUpdateRepo: 'Update Repository',
    updateUpToDate: 'Up to date',
    updateAvailablePrefix: 'Update available: v',
    updateBackup: 'Local changes backed up; recovery reference',
    updateBusy: 'An update is already running',
    updateDirtyWarn: 'Working tree has uncommitted changes; commit or stash first',
    errMcpStale: 'The running CrossMem MCP server is an older version. Please restart your AI client or reload the MCP server and try again.',
    updateNotGitRepo: 'Current installation directory is not a git repository; cannot auto-update.',
    updatePullFailed: 'Git fast-forward pull failed. Please check your network or local branch.',
    updateInstallRolledBack: 'npm install failed and the repository was automatically rolled back.',
    updateBuildRolledBack: 'npm run build failed and the repository was automatically rolled back.',
    updateCheckFailedPrefix: 'Update check failed: ',
    formatUpdateAvailable: (latest, current) => `New version v${latest} available (current v${current}). Click "Update Now".`,
    formatUpdateDone: (prev, next) => `Updated v${prev} -> v${next}. Restart AI clients to apply.`,
    footer: 'CrossMem · Local-first shared memory',
    toastSaved: 'Configuration saved (.bak backup created)',
    toastDoctorOk: 'Doctor passed: all core checks OK',
    toastDoctorWarn: 'Doctor finished: some items need attention',
    toastSelectClient: 'Please select at least one client',
    toastLoadErr: 'Failed to load config',
    toastOpErr: 'Operation failed',
    secretLabelCloud: 'Cloud Token',
    secretLabelGdrive: 'Google Drive Credentials',
    secretLabelWebdav: 'WebDAV Secret',
    secretLabelS3: 'S3/R2 Secret',
    msgEnterSecretPrefix: 'Please enter ',
    msgSecretSavedSuffix: ' encrypted and saved to local SecretStore',
    valVaultRequired: 'Please enter Obsidian Vault Directory (vaultDir)',
    valStateRequired: 'Please enter State Directory (stateDir)',
    valSupabaseUrl: 'Supabase enabled: please enter Project URL',
    valSupabaseKey: 'Supabase enabled: please enter Publishable Key',
    valLocalDir: 'Local archive enabled: please enter localDir',
    valWebdavUrl: 'WebDAV enabled: please enter Base URL',
    valS3Req: 'S3/R2 enabled: please enter Endpoint and Bucket',
    msgCloudFail: 'Supabase connection failed',
    msgArchiveFail: 'Connection failed',
    msgArchiveOk: 'Connected',
    msgIndexDone: 'Index rebuilt',
    msgClientsApplied: 'Client plugin configs applied',
    formatCloudOk: (s) =>
      `Supabase connected · ${s.knowledge ?? 0} cards · ${s.asked ?? 0} asked · ${s.messages ?? 0} messages · ${s.pending ?? 0} pending`,
    formatLocalArchiveReady: (p) => `Local archive ready (${p})`,
    formatIndexDone: (d, c, ms) => `Indexed ${d} docs & ${c} history turns in ${ms}ms`,
    formatClientsApplied: (list) => `Applied plugin config for: ${list.join(', ')}`,
    providerLabels: { local: 'Local Archive', 'google-drive': 'Google Drive', webdav: 'WebDAV', s3: 'S3 / R2' },
  },
  ja: {
    navTasks: "タスク", refreshTasks: "進捗を更新",
    heroTitle: 'CrossMem 設定センター',
    modeInit: '初期化中…',
    modeMcp: 'MCP App 埋め込み',
    modeWeb: 'ローカル Web 設定',
    dirtyBadge: '未保存の変更あり',
    btnDoctor: '環境診断',
    btnRebuild: 'インデックス再構築',
    btnSave: '設定を保存',
    statVault: 'Obsidian Vault',
    statIndex: 'ローカル全文検索',
    statCloud: 'クラウド DB',
    statArchive: 'コールドアーカイブ',
    checking: '確認中',
    vaultReady: 'Obsidian 準備完了',
    vaultMissing: 'Vault 未作成',
    indexReady: 'FTS5 準備完了',
    indexMissing: 'インデックス未作成',
    cloudOn: 'Supabase 有効',
    cloudOff: 'ローカル完結',
    archiveOnPrefix: 'アーカイブ: ',
    archiveOff: 'アーカイブ無効',
    navVault: 'Vault パス',
    navCloud: 'クラウド DB',
    navArchive: 'コールドアーカイブ',
    navClients: 'クライアント・診断',
    navUpdate: 'バージョン・更新',
    secVaultTitle: 'Obsidian Vault と 2 分割構成',
    secVaultDesc: 'ローカルホット層：ノート本体・検索インデックス・要約メモリはこの PC に保存されます',
    lblVaultDir: 'Obsidian Vault パス',
    lblStateDir: '状態・インデックス保存先',
    lblPreset: '同義語プリセット',
    optPresetDefault: '汎用 default',
    optPresetDev: '開発向け developer',
    optPresetLang: '語学学習 language-learner',
    zoneAiTitle: 'AI 専用エリア（Obsidian で折りたたみ可）',
    lblKnowledge: 'ナレッジカード',
    lblInbox: '受信トレイ',
    zoneHumanTitle: 'マイスペース（閲覧・手書き用）',
    lblHandbooks: '要約ハンドブック',
    lblNotes: 'マイノート',
    lblProjects: 'プロジェクト記録',
    lblStudy: '学習・復習記録',
    secCloudTitle: 'クラウドデータベース',
    secCloudDesc: 'ウォーム層（任意）：精製カードと利用統計のみ同期します',
    btnTestConn: '接続テスト',
    lblProvider: 'プロバイダー',
    optCloudNone: '無効 · ローカルのみ',
    optCloudSupabase: 'Supabase',
    lblSecretName: 'シークレット名',
    lblCloudToken: 'ランタイムトークン',
    hintSecretLocal: 'ローカル暗号化保存・再表示なし',
    phCloudToken: '新しいトークンを入力',
    btnEncryptSave: '暗号化保存',
    secretSaved: '暗号化保存済み',
    secretMissing: '未設定',
    unknown: '不明',
    cloudSecurityNote: 'トークンは OS 暗号化（Windows DPAPI）でローカルのみに保存され、UI や AI には公開されません。',
    secArchiveTitle: 'コールドアーカイブ',
    secArchiveDesc: 'コールド層（任意）：元データと完全バックアップを SHA-256 検証付きで保存',
    lblArchiveMethod: '保存方式',
    optArchiveNone: '無効',
    optArchiveLocal: 'ローカル / 同期フォルダ',
    optArchiveGdrive: 'Google Drive',
    optArchiveWebdav: 'WebDAV（Nextcloud / Alist / NAS）',
    optArchiveS3: 'S3 / Cloudflare R2',
    lblLocalArchiveDir: 'アーカイブ先フォルダ',
    lblOptional: '任意',
    lblGdriveJson: 'OAuth 認証情報 JSON',
    hintGdriveJson: 'client_id / refresh_token 等を暗号化保存',
    phGdriveJson: 'Google Drive OAuth JSON を貼り付け',
    lblWebdavSecret: 'アプリパスワード / Secret',
    hintLocalEncrypted: '暗号化保存',
    phWebdavSecret: 'WebDAV パスワードを入力',
    lblS3Secret: 'キーペア',
    hintS3Secret: 'JSON 形式で accessKeyId と secretAccessKey に空でない文字列を指定してください。',
    secClientsTitle: 'クライアント連携と環境診断',
    secClientsDesc: 'プラグイン設定を一括反映（変更前に .bak を自動保存）',
    btnApplyClients: '選択したクライアントに適用',
    cliAgyDesc: 'サイドバー埋め込み UI',
    cliClaudeDesc: 'ローカルプラグイン + フック',
    cliCodexDesc: 'ローカルプラグイン + フック',
    diagHeading: '診断結果',
    diagEmpty: '右上の「環境診断」をクリックして確認できます',
    secUpdateTitle: 'バージョンと自動更新',
    secUpdateDesc: 'GitHub Releases で新版を確認し、安全な fast-forward 更新とロールバックに対応',
    btnCheckUpdate: '更新を確認',
    btnApplyUpdate: '今すぐ更新',
    linkReleaseNotes: 'リリースノート',
    lblUpdateEnabled: '自動更新チェックを有効化',
    hintUpdateEnabled: 'セッション開始時に非同期で軽量チェック',
    lblUpdateAutoApply: '新版検出時にバックグラウンド自動更新',
    hintUpdateAutoApply: 'クリーンな Git 作業ツリーのみ自動 fast-forward',
    lblUpdateInterval: '確認間隔（時間）',
    lblUpdateRepo: '更新元リポジトリ',
    updateUpToDate: '最新バージョンです',
    updateAvailablePrefix: '新版あり: v',
    updateBackup: 'ローカルの変更を保存しました。復元用の参照',
    updateBusy: '更新処理が進行中です',
    updateDirtyWarn: '未コミットの変更があるため自動更新できません',
    errMcpStale: '実行中の CrossMem MCP サーバーが旧バージョンです。クライアントを再起動するか MCP を再読み込みしてください。',
    updateNotGitRepo: '現在のインストール先は Git リポジトリではないため自動更新できません。',
    updatePullFailed: 'Git の fast-forward 取得に失敗しました。ネットワークやブランチ状態を確認してください。',
    updateInstallRolledBack: 'npm install に失敗したため更新前のバージョンへ自動ロールバックしました。',
    updateBuildRolledBack: 'npm run build に失敗したため更新前のバージョンへ自動ロールバックしました。',
    updateCheckFailedPrefix: '更新確認に失敗しました：',
    formatUpdateAvailable: (latest, current) => `新バージョン v${latest} が利用可能です（現在 v${current}）。「今すぐ更新」を押してください`,
    formatUpdateDone: (prev, next) => `v${prev} → v${next} に更新しました。AI クライアントを再起動してください`,
    footer: 'CrossMem · ローカル優先の共有メモリ',
    toastSaved: '設定を保存しました（.bak バックアップ作成済み）',
    toastDoctorOk: '診断完了：すべての主要項目が正常です',
    toastDoctorWarn: '診断完了：確認が必要な項目があります',
    toastSelectClient: 'クライアントを 1 つ以上選択してください',
    toastLoadErr: '設定の読み込みに失敗しました',
    toastOpErr: '操作に失敗しました',
    secretLabelCloud: 'クラウドトークン',
    secretLabelGdrive: 'Google Drive 認証情報',
    secretLabelWebdav: 'WebDAV シークレット',
    secretLabelS3: 'S3/R2 シークレット',
    msgEnterSecretPrefix: '保存する内容を入力してください：',
    msgSecretSavedSuffix: ' をローカル SecretStore に暗号化保存しました',
    valVaultRequired: 'Obsidian Vault パス (vaultDir) を入力してください',
    valStateRequired: '状態保存先 (stateDir) を入力してください',
    valSupabaseUrl: 'Supabase が有効です。Project URL を入力してください',
    valSupabaseKey: 'Supabase が有効です。Publishable Key を入力してください',
    valLocalDir: 'ローカルアーカイブが有効です。保存先 (localDir) を入力してください',
    valWebdavUrl: 'WebDAV が有効です。Base URL を入力してください',
    valS3Req: 'S3/R2 が有効です。Endpoint と Bucket を入力してください',
    msgCloudFail: 'Supabase 接続に失敗しました',
    msgArchiveFail: '接続に失敗しました',
    msgArchiveOk: '接続に成功しました',
    msgIndexDone: 'インデックスを再構築しました',
    msgClientsApplied: 'クライアント設定を適用しました',
    formatCloudOk: (s) =>
      `Supabase 接続成功 · カード ${s.knowledge ?? 0} 件 · 質問 ${s.asked ?? 0} 件 · メッセージ ${s.messages ?? 0} · 保留 ${s.pending ?? 0}`,
    formatLocalArchiveReady: (p) => `ローカルアーカイブ準備完了（${p}）`,
    formatIndexDone: (d, c, ms) => `インデックス再構築完了：${d} 件のノート・${c} 件の履歴（${ms}ms）`,
    formatClientsApplied: (list) => `適用完了：${list.join(' / ')}`,
    providerLabels: { local: 'ローカルアーカイブ', 'google-drive': 'Google Drive', webdav: 'WebDAV', s3: 'S3 / R2' },
  },
};

export function detectInitialLocale(hostLocale?: string): Locale {
  const raw = (hostLocale || (typeof navigator !== 'undefined' ? navigator.language : '') || 'zh').toLowerCase();
  if (raw.startsWith('ja')) return 'ja';
  if (raw.startsWith('zh')) return 'zh';
  return 'en';
}
