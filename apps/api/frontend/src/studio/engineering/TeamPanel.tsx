/* Engineering Center — TeamPanel (V69: split out of EngineeringCenter.tsx). */
import { Activity, ShieldCheck, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { StatusBadge } from "../engineering/controls";
import { type Json, type FieldErrors, ApiError, api, message, SafeInput, Field, EngSelect } from "./shared";

export function TeamPanel() {
  const [members, setMembers] = useState<Json[]>([]);
  const [username, setUsername] = useState("");
  const [role, setRole] = useState("viewer");
  const [events, setEvents] = useState<Json[]>([]);
  const [comments, setComments] = useState<Json[]>([]);
  const [comment, setComment] = useState("");
  const [grants, setGrants] = useState<Json[]>([]);
  const [grant, setGrant] = useState({
    memberId: "",
    resourceType: "collection",
    resourceId: "",
    role: "viewer",
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState("");
  const load = async () => {
    try {
      const [m, a, c, r] = await Promise.all([
        api("/api/collaboration/members"),
        api("/api/audit"),
        api(
          "/api/collaboration/comments?resourceType=workspace&resourceId=current",
        ),
        api("/api/engineering/rbac"),
      ]);
      setMembers(m.members || []);
      setEvents(a.events || []);
      setComments(c.comments || []);
      setGrants(r.grants || []);
      if (!grant.memberId && m.members?.[0])
        setGrant((current) => ({ ...current, memberId: m.members[0].id }));
    } catch (e) {
      setFailure(message(e));
    }
  };
  useEffect(() => {
    void load();
  }, []);
  const action = async (fn: () => Promise<void>) => {
    setFailure("");
    setErrors({});
    try {
      await fn();
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields);
      setFailure(message(e));
    }
  };
  return (
    <div className="eng-columns eng-team-layout">
      <section className="eng-team-members">
        <div data-eng-feature="collaboration" style={{ display: "contents" }}>
        <h3>Workspace members</h3>
        <div className="eng-member-invite">
          <Field
            label="Account"
            field="username"
            error={errors.username}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Username or email"
          />
          <Field
            label="Workspace role"
            field="memberRole"
            description="Permission assigned after the invitation is accepted."
          >
            <EngSelect
              ariaLabel="Workspace role"
              value={role}
              onChange={setRole}
              options={["viewer", "runner", "editor", "admin", "owner"].map(
                (item) => ({
                  value: item,
                  label: item[0].toUpperCase() + item.slice(1),
                }),
              )}
            />
          </Field>
          <button
            className="btn primary eng-form-action"
            disabled={!username.trim()}
            onClick={() =>
              action(async () => {
                await api("/api/collaboration/members", {
                  username: username.trim(),
                  role,
                });
                setUsername("");
                await load();
              })
            }
          >
            Invite
          </button>
        </div>
        <div className="eng-list">
          {members.map((m) => (
            <article key={m.id}>
              <Users />
              <div>
                <b>{m.username}</b>
                <span className="eng-status-line">
                  {m.role} <StatusBadge value={m.status} />
                </span>
              </div>
            </article>
          ))}
        </div>
        </div>
        <div data-eng-feature="resource-rbac" style={{ display: "contents" }}>
        <h3>Resource access rules</h3>
        <div className="eng-rbac-form">
          <EngSelect
            ariaLabel="Member"
            value={grant.memberId}
            onChange={(value) => setGrant({ ...grant, memberId: value })}
            placeholder="Member…"
            options={members.map((m) => ({ value: m.id, label: m.username }))}
          />
          <EngSelect
            ariaLabel="Resource type"
            value={grant.resourceType}
            onChange={(value) => setGrant({ ...grant, resourceType: value })}
            options={["workspace", "collection", "environment", "workflow"].map(
              (item) => ({
                value: item,
                label: item[0].toUpperCase() + item.slice(1),
              }),
            )}
          />
          <SafeInput
            field="resourceId"
            error={errors.resourceId}
            placeholder="Resource ID"
            value={grant.resourceId}
            onChange={(e) => setGrant({ ...grant, resourceId: e.target.value })}
          />
          <EngSelect
            ariaLabel="Resource role"
            value={grant.role}
            onChange={(value) => setGrant({ ...grant, role: value })}
            options={["viewer", "runner", "editor", "admin", "owner"].map(
              (item) => ({
                value: item,
                label: item[0].toUpperCase() + item.slice(1),
              }),
            )}
          />
          <button
            className="btn"
            disabled={!grant.memberId || !grant.resourceId.trim()}
            onClick={() =>
              action(async () => {
                await api("/api/engineering/rbac/grants", grant);
                setGrant({ ...grant, resourceId: "" });
                await load();
              })
            }
          >
            Grant
          </button>
        </div>
        <div className="eng-list">
          {grants.map((g) => (
            <article key={g.id}>
              <ShieldCheck />
              <div>
                <b>
                  {g.username} · {g.role}
                </b>
                <span>
                  {g.resource_type}:{g.resource_id}
                </span>
              </div>
              <button
                onClick={() =>
                  action(async () => {
                    await api("/api/engineering/rbac/grants", { delete: g.id });
                    await load();
                  })
                }
              >
                ×
              </button>
            </article>
          ))}
        </div>
        </div>
        <div data-eng-feature="collaboration" style={{ display: "contents" }}>
        <h3>Review comments</h3>
        <div className="eng-inline">
          <SafeInput
            field="comment"
            error={errors.comment}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Comment on this workspace"
          />
          <button
            className="btn"
            disabled={!comment.trim()}
            onClick={() =>
              action(async () => {
                await api("/api/collaboration/comments", {
                  resourceType: "workspace",
                  resourceId: "current",
                  body: comment.trim(),
                });
                setComment("");
                await load();
              })
            }
          >
            Add
          </button>
        </div>
        <div className="eng-list">
          {comments.map((c) => (
            <article key={c.id} data-tone={c.resolved ? "ok" : "neutral"}>
              <div>
                <b>{c.body}</b>
                <span className="eng-status-line">{c.created_at} {c.resolved && <StatusBadge tone="ok" label="Resolved" />}</span>
              </div>
              {!c.resolved && (
                <button
                  onClick={() =>
                    action(async () => {
                      await api("/api/collaboration/comments", {
                        resolve: c.id,
                      });
                      await load();
                    })
                  }
                >
                  ✓
                </button>
              )}
            </article>
          ))}
        </div>
        {failure && <p className="eng-error">{failure}</p>}
        </div>
      </section>
      <section className="eng-team-audit" data-eng-feature="audit-log">
        <h3>Audit trail</h3>
        <div className="eng-list audit">
          {events.map((e) => (
            <article key={e.id}>
              <Activity />
              <div>
                <b>{e.action}</b>
                <span>
                  {e.resource_type} · {e.created_at}
                </span>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
