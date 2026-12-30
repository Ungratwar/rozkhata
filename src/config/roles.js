const permissions = {
  'pricing.update': ['admin'],
  'registration.register': ['admin', 'sales'],
  'registration.staff': ['admin'],
  'registration.status': ['admin'],
  'registration.provision': ['admin'],
  'payments.configure': ['admin'],
  'payments.review': ['admin'],
  'payments.image': ['admin'],
  'payments.proof': ['vendor'],
  'payments.quote': ['vendor', 'admin'],
  'payments.confirm': ['admin'],
  'user.profile': ['admin', 'sales', 'customer', 'vendor'],
  'catalogue.shop': ['vendor'],
  'catalogue.product': ['vendor'],
  'catalogue.account': ['vendor'],
  'catalogue.approve': ['vendor'],
  'catalogue.sale': ['vendor'],
  'catalogue.dashboard': ['vendor'],
};
const roles = ['admin', 'sales', 'vendor', 'customer'];
const roleRights = new Map(
  roles.map((role) => [role, Object.keys(permissions).filter((right) => permissions[right].includes(role))]),
);
module.exports = { roles, roleRights, rolesFor: (right) => roles.filter((role) => roleRights.get(role).includes(right)) };
