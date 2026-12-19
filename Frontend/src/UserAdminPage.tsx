import { useCallback, useEffect, useState } from "react"
import { LoaderCircle, ShieldCheck, Users } from "lucide-react"
import { api, type CurrentUser, type Role, type UserItem } from "./api"

interface UserAdminPageProps {
  currentUser: CurrentUser
}

const roles: Role[] = ["READ", "WRITE", "CUSTODIAN", "ADMIN"]

const UserAdminPage = ({ currentUser }: UserAdminPageProps) => {
  const [users, setUsers] = useState<UserItem[]>([])
  const [loading, setLoading] = useState(true)
  const [updatingId, setUpdatingId] = useState("")
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const isAdmin = currentUser.role === "ADMIN"

  const loadUsers = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      setUsers(await api.users())
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load users.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    api.users().then((items) => {
      if (active) setUsers(items)
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Unable to load users.")
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [])

  const changeRole = async (user: UserItem, role: Role) => {
    if (role === user.role) return
    setUpdatingId(user.id)
    setError("")
    setNotice("")
    try {
      const updated = await api.setRole(user.id, role)
      setUsers((current) => current.map((item) => item.id === updated.id ? updated : item))
      setNotice(`Access updated for ${updated.email}.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update user access.")
      await loadUsers()
    } finally {
      setUpdatingId("")
    }
  }

  return (
    <section className="min-h-0 flex-1 overflow-y-auto">
      <header className="border-b border-line/60 bg-subtle/60 px-6 py-6 backdrop-blur md:px-10">
        <h1 className="text-2xl font-semibold tracking-tight">Access management</h1>
        <p className="mt-1 text-sm text-muted">
          {isAdmin ? "Manage workspace roles and permissions." : "Grant or revoke WRITE access for users."}
        </p>
      </header>
      <div className="mx-auto max-w-5xl px-5 py-7 md:px-10">
        {error && <p role="alert" className="mb-4 rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">{error}</p>}
        {notice && <p role="status" className="mb-4 rounded-md border border-success/30 bg-success/10 px-4 py-3 text-sm text-success">{notice}</p>}
        <div className="mb-4 flex items-center gap-2 text-sm text-muted"><Users size={17} />Registered users</div>
        {loading ? (
          <div className="flex items-center gap-2 py-10 text-sm text-muted"><LoaderCircle size={18} className="animate-spin" /> Loading users…</div>
        ) : (
          <div className="overflow-hidden rounded-lg border border-line bg-surface">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="bg-subtle/70 text-xs font-medium uppercase tracking-wide text-muted">
                  <tr><th className="px-4 py-3">Person</th><th className="px-4 py-3">Workspace role</th><th className="px-4 py-3">Access</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {users.map((user) => {
                    const protectedSystemAdmin = user.systemAdmin
                    const canChange = isAdmin
                      ? !protectedSystemAdmin
                      : user.role === "READ" || user.role === "WRITE"
                    const choices = isAdmin
                      ? roles
                      : user.role === "CUSTODIAN" || user.role === "ADMIN"
                        ? [user.role]
                        : roles.slice(0, 2)
                    return (
                      <tr key={user.id} className="hover:bg-subtle/40">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-accent/35 bg-accent-soft/45 font-semibold text-accent-hover">
                              {(user.displayName || user.email).charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0"><p className="truncate font-medium text-fg">{user.email}</p>
                              {user.displayName && <p className="truncate text-xs text-muted">{user.displayName}</p>}</div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {protectedSystemAdmin ? <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-hover"><ShieldCheck size={14} />System admin</span> : (
                            <select value={user.role} disabled={!canChange || updatingId === user.id}
                              onChange={(event) => void changeRole(user, event.target.value as Role)}
                              aria-label={`Role for ${user.email}`}
                              className="rounded-md border border-line bg-surface px-3 py-2 text-sm font-medium text-fg outline-none focus:border-accent disabled:bg-subtle disabled:text-muted">
                              {choices.map((role) => <option key={role} value={role}>{role}</option>)}
                            </select>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted">
                          {user.role === "READ" ? "View sources and ask questions" :
                            user.role === "WRITE" ? "Add and manage documents" :
                              user.role === "CUSTODIAN" ? "Manage user access" : "Full workspace administration"}
                          {updatingId === user.id && <LoaderCircle size={14} className="ml-2 inline animate-spin" />}
                        </td>
                      </tr>
                    )
                  })}
                  {users.length === 0 && <tr><td colSpan={3} className="px-5 py-10 text-center text-sm text-muted">No users found.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <aside className="mt-5 flex gap-3 rounded-lg border border-accent/20 bg-accent-soft/20 p-4">
          <ShieldCheck size={18} className="mt-0.5 shrink-0 text-accent" />
          <div>
            <h2 className="text-sm font-semibold text-fg">Role permissions</h2>
            <p className="mt-1 text-sm leading-6 text-muted">
              New sign-ins start with READ access. CUSTODIAN can grant WRITE to standard users;
              only ADMIN can assign CUSTODIAN or ADMIN roles. The system admin cannot be changed here.
            </p>
          </div>
        </aside>
      </div>
    </section>
  )
}

export default UserAdminPage
