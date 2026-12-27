import { QuestionAdmin } from "./QuestionAdmin";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ShieldCheck,
  Settings2,
  Users,
  KeyRound,
  FlaskConical,
  BookOpen,
  ScrollText,
  AudioLines,
  Check,
  Play,
  RefreshCw,
} from "lucide-react";
import type { PublicUser } from "../../shared/protocol";
import { subjects } from "../../shared/protocol";
import { api, json, testProviderConnection } from "../services/api";
import { Brand, ErrorNotice, errorText, Spinner, download } from "./ui";
interface Config {
  id: string;
  model: string;
  baseUrl: string;
  subjectMap: string;
  enabled: boolean;
  vision: boolean;
  timeoutMs: number;
  hasKey: boolean;
  apiMode?: string;
  updatedAt: string;
}
interface UserRow {
  id: string;
  displayName: string;
  role: string;
  status: string;
  bindings: { deviceId: string; slot: number | null }[];
}
interface RequestRow {
  id: string;
  type: string;
  detail: string;
  status: string;
  createdAt: string;
}
export function Admin({
  user,
  onLogout,
}: {
  user: PublicUser;
  onLogout: () => void;
}) {
  const [tab, setTab] = useState("providers"),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [configs, setConfigs] = useState<Config[]>([]),
    [which, setWhich] = useState("gemini"),
    [key, setKey] = useState(""),
    [model, setModel] = useState(""),
    [baseUrl, setBaseUrl] = useState(
      "https://generativelanguage.googleapis.com/v1beta",
    ),
    [enabled, setEnabled] = useState(true),
    [vision, setVision] = useState(true),
    [mapping, setMapping] = useState<string[]>(["*"]),
    [timeout, setTimeoutValue] = useState(60000),
    [busy, setBusy] = useState(false),
    [testProgress, setTestProgress] = useState(""),
    [models, setModels] = useState<string[]>([]),
    [users, setUsers] = useState<UserRow[]>([]),
    [logs, setLogs] = useState<
      {
        id: string;
        action: string;
        targetId: string;
        detail: string;
        createdAt: string;
      }[]
    >([]),
    [requests, setRequests] = useState<RequestRow[]>([]),
    [skills, setSkills] = useState<
      {
        id: string;
        name: string;
        enabled: boolean;
        inputSchema: unknown;
        outputSchema: unknown;
        subject: string;
      }[]
    >([]),
    [speech, setSpeech] = useState({
      stt: "system",
      tts: "system",
      language: "zh-CN",
      rate: 1,
      autoInterrupt: false,
      recognizer: "vision",
    }),
    [stats, setStats] = useState<Record<string, number>>({}),
    [testInput, setTestInput] = useState("{}");
  async function task(fn: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    setNotice("");
    setTestProgress("");
    try {
      await fn();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    const [p, u, l, r, s, sp, st] = await Promise.all([
      api<{ providers: Config[] }>("/admin/providers"),
      api<{ users: UserRow[] }>("/admin/users"),
      api<{ logs: typeof logs }>("/admin/audit"),
      api<{ requests: RequestRow[] }>("/admin/requests"),
      api<{ skills: typeof skills }>("/admin/skills"),
      api<{ config: string }>("/admin/speech"),
      api<Record<string, number>>("/admin/overview"),
    ]);
    setConfigs(p.providers);
    setUsers(u.users);
    setLogs(l.logs);
    setRequests(r.requests);
    setSkills(s.skills);
    setSpeech(JSON.parse(sp.config));
    setStats(st);
  }
  useEffect(() => {
    void task(refresh);
  }, []);
  useEffect(() => {
    const c = configs.find((c) => c.id === which);
    setKey("");
    setModel(c?.model ?? "");
    setBaseUrl(
      c?.baseUrl ??
        (which === "gemini"
          ? "https://generativelanguage.googleapis.com/v1beta"
          : "https://api.deepseek.com"),
    );
    setEnabled(c?.enabled ?? true);
    setVision(c?.vision ?? which === "gemini");
    setMapping(c ? JSON.parse(c.subjectMap) : ["*"]);
    setTimeoutValue(c?.timeoutMs ?? 60000);
    setModels([]);
  }, [which, configs]);
  if (user.role !== "ADMIN")
    return (
      <main className="access-denied">
        <ShieldCheck size={40} />
        <h1>需要管理员权限</h1>
        <p>此账号没有访问管理控制台的权限。</p>
        <a className="primary" href="https://onclasstime.vercel.app">
          返回学习空间
        </a>
      </main>
    );
  const tabs = [
    { id: "providers", title: "AI 模型服务", Icon: KeyRound },
    { id: "speech", title: "语音与识别", Icon: AudioLines },
    { id: "skills", title: "教学 Skill", Icon: FlaskConical },
    { id: "users", title: "用户管理", Icon: Users },
    { id: "questions", title: "题库管理", Icon: BookOpen },
    { id: "requests", title: "恢复与删除审核", Icon: Settings2 },
    { id: "audit", title: "安全审计", Icon: ScrollText },
  ];
  return (
    <main className="admin-shell">
      <aside className="admin-nav">
        <Brand small />
        <span className="eyebrow">ADMINISTRATION</span>
        <h3>系统管理</h3>
        {tabs.map(({ id, title, Icon }) => (
          <button
            className={tab === id ? "active" : ""}
            key={id}
            onClick={() => {
              setTab(id);
              setError("");
              setNotice("");
            }}
          >
            <Icon size={17} />
            {title}
          </button>
        ))}
        <div className="admin-nav-bottom">
          <a href="https://onclasstime.vercel.app">
            <ArrowLeft size={15} />
            下载客户端
          </a>
          <button onClick={onLogout}>退出管理员</button>
        </div>
      </aside>
      <section className="admin-content">
        <header>
          <div>
            <span className="eyebrow">ONCLASSTIME / CONTROL CENTER</span>
            <h1>{tabs.find((t) => t.id === tab)?.title}</h1>
          </div>
          <button className="secondary" onClick={() => void task(refresh)}>
            <RefreshCw size={15} />
            刷新
          </button>
        </header>
        <div className="admin-stats">
          {Object.entries({
            users: "账号",
            questions: "题库",
            messages: "消息",
            executions: "工具执行",
          }).map(([key, label]) => (
            <div key={key}>
              <span>{label}</span>
              <strong>{stats[key] ?? "—"}</strong>
            </div>
          ))}
        </div>
        <ErrorNotice message={error} />
        {notice && <p className="success-notice">{notice}</p>}
        {busy && (
          <div className="admin-busy">
            <Spinner />
            {testProgress || "处理中…"}
          </div>
        )}
        {tab === "providers" && (
          <div className="admin-card">
            <div className="segmented provider-tabs">
              <button
                className={which === "gemini" ? "selected" : ""}
                disabled={busy}
                onClick={() => setWhich("gemini")}
              >
                Google Gemini
              </button>
              <button
                className={which === "deepseek" ? "selected" : ""}
                disabled={busy}
                onClick={() => setWhich("deepseek")}
              >
                DeepSeek
              </button>
            </div>
            <h2>
              {which === "gemini"
                ? "Gemini · Authorization Key"
                : "DeepSeek · API 配置"}
            </h2>
            <p className="muted">
              {which === "gemini"
                ? `接受 AQ 等格式密钥，无需修改前缀。当前接口：${configs.find((c) => c.id === "gemini")?.apiMode === "interactions" ? "Google Interactions（流式）" : "Google generateContent"}。测试读取已保存的配置，请先保存更改。`
                : "自定义模型与地址。地址必须由服务端 AI_ALLOWED_HOSTS 允许。"}
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void task(async () => {
                  const keyChanged = !!key.trim();
                  setTestProgress(
                    keyChanged
                      ? "正在验证新密钥，验证通过后才替换原密钥…"
                      : "正在保存配置…",
                  );
                  await api("/admin/providers/" + which, {
                    method: "PUT",
                    body: json({
                      ...(key ? { key } : {}),
                      model,
                      baseUrl,
                      enabled,
                      vision,
                      subjects: mapping,
                      timeoutMs: timeout,
                      expectedUpdatedAt: configs.find((c) => c.id === which)
                        ?.updatedAt,
                    }),
                  });
                  await refresh();
                  setNotice(
                    keyChanged
                      ? "新密钥认证检查通过，已加密替换。请执行真实连接测试确认生成能力。"
                      : "配置已保存，原密钥保持不变。",
                  );
                });
              }}
            >
              <label>
                服务端密钥
                <input
                  type="password"
                  autoComplete="off"
                  disabled={busy}
                  value={key}
                  onChange={(e) => {
                    setKey(e.target.value);
                    setModels([]);
                  }}
                  placeholder={
                    configs.some((c) => c.id === which)
                      ? "•••••••• 已加密保存；留空保留当前密钥"
                      : "输入服务密钥（支持 AQ）"
                  }
                />
              </label>
              <p className="muted">
                填写新密钥后点击“验证密钥并保存”；验证失败会保留原配置。留空时不更换密钥。
              </p>
              {configs.find((c) => c.id === which)?.updatedAt && (
                <p className="muted">
                  配置更新时间：
                  {new Date(
                    configs.find((c) => c.id === which)!.updatedAt,
                  ).toLocaleString()}
                </p>
              )}
              <div className="form-two">
                <label>
                  API Base URL
                  <input
                    type="url"
                    disabled={busy}
                    value={baseUrl}
                    onChange={(e) => {
                      setBaseUrl(e.target.value);
                      setModels([]);
                    }}
                    required
                  />
                </label>
                <label>
                  请求超时 (ms)
                  <input
                    type="number"
                    min="5000"
                    max="180000"
                    value={timeout}
                    onChange={(e) => setTimeoutValue(Number(e.target.value))}
                  />
                </label>
              </div>
              <label>
                模型标识
                <input
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  list="provider-models"
                  placeholder="输入管理员选定的模型 ID"
                  required
                />
                <datalist id="provider-models">
                  {models.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
                {models.length > 0 && (
                  <select
                    aria-label="从实时模型列表选择"
                    value=""
                    onChange={(e) => setModel(e.target.value)}
                  >
                    <option value="" disabled>
                      从 {models.length} 个实时模型中选择
                    </option>
                    {models.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                )}
              </label>
              <div className="form-row">
                <label className="check">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={(e) => setEnabled(e.target.checked)}
                  />
                  启用服务
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={vision}
                    onChange={(e) => setVision(e.target.checked)}
                  />
                  所选模型支持图片（手写识别）
                </label>
              </div>
              <label>学科路由（精确学科优先，* 为默认）</label>
              <div className="subject-checks">
                {[{ id: "*", name: "默认全部" }, ...subjects].map((s) => (
                  <label key={s.id} className="check">
                    <input
                      type="checkbox"
                      checked={mapping.includes(s.id)}
                      onChange={(e) =>
                        setMapping(
                          e.target.checked
                            ? [...mapping, s.id]
                            : mapping.filter((v) => v !== s.id),
                        )
                      }
                    />
                    {s.name}
                  </label>
                ))}
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() =>
                    void task(async () => {
                      const r = await api<{ models: string[] }>(
                        "/admin/providers/" + which + "/models",
                        {
                          method: "POST",
                          cache: "no-store",
                          body: json({
                            baseUrl,
                            ...(key.trim() ? { key: key.trim() } : {}),
                          }),
                        },
                      );
                      setModels(r.models);
                      setNotice(
                        `已实时读取 ${r.models.length} 个模型（${new Date().toLocaleTimeString()}），可在下拉框选择。${key.trim() ? "使用当前输入的新密钥查询，尚未保存。" : "使用已保存的密钥查询。"}`,
                      );
                    })
                  }
                >
                  读取模型列表
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() =>
                    void task(async () => {
                      const r = await testProviderConnection(
                        which,
                        setTestProgress,
                      );
                      setNotice(
                        `真实连接成功 · ${r.model} · ${r.elapsedMs} ms · ${r.reply}`,
                      );
                    })
                  }
                >
                  <Play size={15} />
                  真实连接测试
                </button>
                <button className="primary" disabled={busy}>
                  <Check size={15} />
                  {key.trim() ? "验证密钥并保存" : "保存配置"}
                </button>
              </div>
            </form>
          </div>
        )}
        {tab === "speech" && (
          <div className="admin-card">
            <h2>系统语音与多模态识别</h2>
            <p className="muted">
              桌面版 STT 使用 Windows 已安装语言包；TTS
              使用系统语音。识别不可用会明确提示，不以模拟成功回退。自动语音打断当前关闭，使用点击
              / 快捷键打断。
            </p>
            <label>
              默认语言
              <select
                value={speech.language}
                onChange={(e) =>
                  setSpeech({ ...speech, language: e.target.value })
                }
              >
                <option value="zh-CN">普通话</option>
                <option value="en-US">English</option>
              </select>
            </label>
            <label>
              默认语速 {speech.rate}×
              <input
                type="range"
                min=".5"
                max="2"
                step=".1"
                value={speech.rate}
                onChange={(e) =>
                  setSpeech({ ...speech, rate: Number(e.target.value) })
                }
              />
            </label>
            <p>手写引擎：配置的视觉模型（须在 AI 服务中启用图片能力）</p>
            <button
              className="primary"
              onClick={() =>
                void task(async () => {
                  await api("/admin/speech", {
                    method: "PUT",
                    body: json(speech),
                  });
                  setNotice("语音默认设置已保存");
                })
              }
            >
              保存设置
            </button>
          </div>
        )}
        {tab === "skills" && (
          <div className="admin-card">
            <p className="muted">
              参数和输出均经过 Schema
              校验；工具仅限当前学科。测试会运行计算器，不修改学生课堂。
            </p>
            <label>
              工具测试输入 (JSON)
              <textarea
                value={testInput}
                onChange={(e) => setTestInput(e.target.value)}
                rows={4}
              />
            </label>
            {skills.map((s) => (
              <div className="skill-admin-row" key={s.id}>
                <div>
                  <b>{s.name}</b>
                  <small>
                    {s.id} · {s.subject}
                  </small>
                  <details>
                    <summary>输入 / 输出 Schema</summary>
                    <pre>
                      {json({ input: s.inputSchema, output: s.outputSchema })}
                    </pre>
                  </details>
                </div>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={s.enabled}
                    onChange={(e) =>
                      void task(async () => {
                        await api("/admin/skills/" + s.id, {
                          method: "PATCH",
                          body: json({ enabled: e.target.checked }),
                        });
                        await refresh();
                      })
                    }
                  />
                  启用
                </label>
                <button
                  className="secondary"
                  onClick={() =>
                    void task(async () => {
                      const r = await api("/admin/skills/" + s.id + "/test", {
                        method: "POST",
                        body: json(JSON.parse(testInput)),
                      });
                      setNotice(json(r));
                    })
                  }
                >
                  运行测试
                </button>
              </div>
            ))}
          </div>
        )}
        {tab === "users" && (
          <div className="admin-card table-scroll">
            <table>
              <thead>
                <tr>
                  <th>账号</th>
                  <th>角色 / 状态</th>
                  <th>登录方式</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      {u.displayName}
                      <small>{u.id.slice(0, 8)}</small>
                    </td>
                    <td>
                      {u.role} · {u.status}
                    </td>
                    <td>用户名 / 密码</td>
                    <td>
                      <button
                        className="secondary"
                        disabled={u.id === user.id || u.status === "DELETED"}
                        onClick={() =>
                          void task(async () => {
                            await api("/admin/users/" + u.id, {
                              method: "PATCH",
                              body: json({
                                status:
                                  u.status === "ACTIVE" ? "FROZEN" : "ACTIVE",
                              }),
                            });
                            await refresh();
                          })
                        }
                      >
                        {u.status === "ACTIVE" ? "冻结" : "解除冻结"}
                      </button>
                      <button
                        className="text-button"
                        disabled={u.status === "DELETED"}
                        onClick={() => {
                          const reason = prompt(
                            "核验申请人身份后填写恢复原因（至少10字）；会撤销其会话：",
                          );
                          if (!reason) return;
                          void task(async () => {
                            const r = await api<{ recoveryCode: string }>(
                              "/admin/users/" + u.id + "/recovery",
                              { method: "POST", body: json({ reason }) },
                            );
                            setNotice(
                              "一次性账号恢复码，请通过安全渠道交给申请人：" +
                                r.recoveryCode,
                            );
                          });
                        }}
                      >
                        签发恢复码
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {tab === "questions" && <QuestionAdmin />}
        {tab === "requests" && (
          <div className="admin-card">
            {!requests.length ? (
              <p className="muted">暂时没有审核申请。</p>
            ) : (
              requests.map((r) => (
                <div className="request-admin-row" key={r.id}>
                  <b>
                    {r.type} · {r.status}
                  </b>
                  <small>{new Date(r.createdAt).toLocaleString()}</small>
                  <p>{r.detail}</p>
                  {r.status === "PENDING" && (
                    <div className="modal-actions">
                      {(
                        [
                          "RESOLVED",
                          "REJECTED",
                          ...(r.type === "DELETE_ACCOUNT"
                            ? ["DELETE_DATA"]
                            : []),
                        ] as const
                      ).map((action) => (
                        <button
                          className={
                            action === "DELETE_DATA"
                              ? "secondary danger"
                              : "secondary"
                          }
                          key={action}
                          onClick={() => {
                            if (
                              action === "DELETE_DATA" &&
                              !confirm(
                                "永久删除该用户全部课堂并匿名化账号，确认已核验申请人？",
                              )
                            )
                              return;
                            const reason = prompt(
                              "填写处理说明（至少5字）；恢复/重绑定请先在设备页处理：",
                            );
                            if (!reason) return;
                            void task(async () => {
                              await api(
                                "/admin/requests/" + r.id + "/resolve",
                                {
                                  method: "POST",
                                  body: json({ action, reason }),
                                },
                              );
                              await refresh();
                              setNotice("申请处理已记录");
                            });
                          }}
                        >
                          {action === "RESOLVED"
                            ? "记录已处理"
                            : action === "REJECTED"
                              ? "拒绝申请"
                              : "执行账号删除"}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
        {tab === "audit" && (
          <div className="admin-card table-scroll">
            <table>
              <thead>
                <tr>
                  <th>时间</th>
                  <th>操作</th>
                  <th>目标 / 详情</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td>{new Date(l.createdAt).toLocaleString()}</td>
                    <td>{l.action}</td>
                    <td>
                      <small>{l.targetId}</small>
                      <pre>{l.detail}</pre>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
