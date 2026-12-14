/** Project roles never confer account-wide authority. Ownership comes from storage. */
export function getProjectPermissions(project, user, membership) {
  let accessRole = null;
  if (project && typeof user?.id === 'string' && user.id && ['tenant','operator'].includes(user.role)) {
    if (user.role === 'operator') accessRole = 'operator';
    else if (project.owner_id === user.id) accessRole = 'owner';
    else if (membership?.project_id === project.id && membership?.user_id === user.id && ['viewer','editor','admin'].includes(membership.role)) accessRole = membership.role;
  }
  const administrator = ['owner','operator','admin'].includes(accessRole);
  return {
    accessRole,
    read: accessRole !== null,
    configure: administrator || accessRole === 'editor',
    manageKeys: administrator,
    manageMembers: administrator,
    deleteProject: accessRole === 'operator',
  };
}

export class ProjectAccessError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

export function validateMemberId(userId) {
  if (typeof userId !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(userId)) {
    throw new ProjectAccessError('Use a valid existing user ID.');
  }
  return userId;
}

export function validateMembership(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length !== 1 || !Object.hasOwn(input,'role') || !['viewer','editor','admin'].includes(input.role)) {
    throw new ProjectAccessError('Membership must contain only role: viewer, editor or admin.');
  }
  return {role:input.role};
}

/** Pass the transaction after locking the project for all mutations. */
export async function readProjectPermissions(db, project, user) {
  let membership;
  if (project && user?.role !== 'operator' && project.owner_id !== user?.id) {
    const {rows} = await db.query('SELECT project_id,user_id,role FROM project_members WHERE project_id=$1 AND user_id=$2',[project.id,user?.id]);
    membership = rows[0];
  }
  return getProjectPermissions(project,user,membership);
}

export function projectAccessFailure(permissions, action) {
  if (!permissions.read) return {status:404,error:'Project not found'};
  if (!permissions[action]) return {status:403,error:'Project permission required'};
  return null;
}
