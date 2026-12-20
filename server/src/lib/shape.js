/** Remove database internals from a document. */
export const strip = (doc) => {
  if (!doc) return doc;
  const { _id, ...rest } = doc;
  return rest;
};

export const publicUser = (u) =>
  u && {
    id: u.id,
    name: u.name,
    username: u.username,
    profile_picture: u.profile_picture ?? null,
    status: u.status ?? null,
    last_seen: u.last_seen ?? null,
    created_at: u.created_at,
  };

/** The signed-in user's own profile. Never includes credentials or relationship lists. */
export const privateUser = (u) =>
  u && {
    ...publicUser(u),
    email: u.email,
    phone: u.phone,
    account_status: u.account_status || 'active',
  };

export const relationship = (me, id) =>
  me.id === id ? 'self'
    : me.contacts?.includes(id) ? 'contact'
    : me.sent_requests?.includes(id) ? 'sent'
    : me.friend_requests?.includes(id) ? 'incoming'
    : 'none';
