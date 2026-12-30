'use strict';

const { requireValue: check } = require('./billing.service');
const params = require('../validations/directory.validation');
module.exports = (query, data) => {
  const { error, value } = params.validate(query);
  check(!error, 'Invalid directory query');
  const { list, q, filter, sort, page, limit } = value;
  const rows =
    list === 'sales-team'
      ? data.staff.map((s) => ({
          id: s._id,
          name: s.name,
          phone: s.phone,
          status: s.active ? 'active' : 'disabled',
          at: s.created,
          staff: s,
        }))
      : list === 'proofs'
        ? data.proofs.map((p) => ({
            id: p._id,
            name: data.vendors.find((v) => v.id === p.shop)?.name || p.shop,
            ref: p.ref,
            at: p.created,
            status: p.status,
            proof: p,
          }))
        : list === 'payments'
          ? data.vendors.flatMap((v) =>
              v.payments.map((p) => ({
                id: p.ref,
                name: v.name,
                phone: v.phone,
                ref: p.ref,
                status: 'paid',
                at: p.confirmed,
                payment: p,
              })),
            )
          : data.vendors.map((v) => ({
              id: v.id,
              name: v.name,
              phone: v.phone,
              source: v.source,
              status: v.status,
              at: v.registered,
              due: v.paidUntil,
              business: v,
            }));
  const filtered = rows.filter(
    (r) =>
      (!filter || r.status === filter) &&
      [r.id, r.name, r.phone, r.ref, r.source, r.business?.ownerName, r.business?.kind, r.payment?.code]
        .join(' ')
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  filtered.sort((a, b) =>
    sort === 'name'
      ? a.name.localeCompare(b.name)
      : sort === 'latest'
        ? +new Date(b.at || 0) - +new Date(a.at || 0)
        : +new Date(a.due || 0) - +new Date(b.due || 0),
  );
  return require('../models/plugins').paginate(filtered, page, limit);
};
