// Toiminnot, joita verkkosivu kutsuu. Palvelin tarjoaa ne osoitteessa POST /api/<nimi>, ja
// kokeiluversio kutsuu samoja funktioita suoraan selaimessa.
import { UserError } from './rules.js';

const mine = ({ id, resourceId, resource, date, start, end, startAt }) => ({ id, resourceId, resource, date, start, end, startAt });

/** @param auth { isAdmin(user), login(user, code, client), logout(user) } */
export function createRpc({ service, dialog, auth }) {
  const admin = (user) => { if (!auth.isAdmin(user)) throw new UserError('forbidden', 'Kirjaudu ensin ylläpitäjäksi.'); };

  const state = (user) => {
    const isAdmin = auth.isAdmin(user);
    return {
      today: service.today(),
      now: service.now(),
      me: { name: user.name, admin: isAdmin },
      resources: service.resources({ all: isAdmin }).map((r) => ({ ...r, next: r.active ? service.nextFree(r, user.id) : null })),
      bookings: service.upcoming(user.id).map(mine),
      notices: service.notices(user.id).map(mine)
    };
  };

  const calls = {
    state,
    day: (user, { resourceId, date }) => service.day(resourceId, date, user.id),
    book: (user, p) => mine({ ...service.book(user.id, p), resource: service.resource(p.resourceId).name }),
    cancel: (user, { id }) => mine(service.cancel(user.id, id)),
    acknowledge: (user, { id }) => { service.acknowledge(user.id, id); return true; },
    setName: (user, { name }) => service.setName(user.id, name),
    chat: (user, { text, action }) => dialog.respond(user.id, { text, action }),
    login: (user, { code }, client) => { auth.login(user, code, client); return true; },
    logout: (user) => { auth.logout(user); return true; },
    createResource: (user, p) => { admin(user); return service.createResource(p); },
    updateResource: (user, { id, ...change }) => { admin(user); return service.updateResource(id, change); },
    allBookings: (user) => { admin(user); return service.allUpcoming().map((b) => ({ ...mine(b), person: b.person })); },
    adminCancel: (user, { id }) => { admin(user); return mine(service.cancelAsAdmin(id)); }
  };

  return {
    has: (name) => Object.hasOwn(calls, name),
    call: (name, user, params, client) => calls[name](user, params ?? {}, client)
  };
}
