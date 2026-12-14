const MODES = new Set(['open', 'approval']);
const ROLES = new Set(['tenant', 'operator']);
const STATES = new Set(['pending', 'approved']);

export class EnrollmentDecisionError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'EnrollmentDecisionError';
    this.status = status;
  }
}

function invalidConfiguration() {
  throw new EnrollmentDecisionError(400, 'Invalid enrollment mode or role.');
}

/** Return the persisted initial enrollment state for a new project. */
export function initialEnrollment({ mode, role } = {}) {
  if (!MODES.has(mode) || !ROLES.has(role)) invalidConfiguration();
  return mode === 'approval' && role === 'tenant' ? 'pending' : 'approved';
}

/** Decide an operator approval transition against the row locked by the caller. */
export function approveEnrollment(current, { role } = {}) {
  if (role !== 'operator') throw new EnrollmentDecisionError(403, 'Operator access required');
  if (!current || typeof current !== 'object') throw new EnrollmentDecisionError(404, 'Project not found');
  if (!STATES.has(current.enrollment)) throw new EnrollmentDecisionError(400, 'Invalid project enrollment state.');
  return { enrollment: 'approved', changed: current.enrollment === 'pending' };
}

