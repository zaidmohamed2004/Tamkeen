// Architecture conformance rules (M3). CI fails if any rule is broken, so the code cannot drift
// away from the component view (docs/diagrams/c4-l3-api-components.py and its .svg).
module.exports = {
  forbidden: [
    {
      name: 'modules-do-not-import-each-other',
      comment: 'A module talks to another module only through the service object the composition root (app.js) passes in.',
      severity: 'error',
      from: { path: '^src/modules/([^/]+)/' },
      to: { path: '^src/modules/([^/]+)/', pathNot: '^src/modules/$1/' },
    },
    {
      name: 'only-index-is-public',
      comment: 'Outside a module, only its index.js may be imported (its public interface).',
      severity: 'error',
      from: { path: '^src/', pathNot: '^src/modules/' },
      to: { path: '^src/modules/[^/]+/', pathNot: '^src/modules/[^/]+/index\\.js$' },
    },
    {
      name: 'modules-never-open-a-database',
      comment: 'Modules get a store (or, for the Consent Module only, the vault) injected. They never import drivers or adapters.',
      severity: 'error',
      from: { path: '^src/modules/' },
      to: { path: ['^src/adapters/', '^src/infra/', 'node_modules/mongodb'] },
    },
    {
      name: 'pipeline-is-independent',
      comment: 'Filters in the request pipeline do not know any business module (pipes and filters).',
      severity: 'error',
      from: { path: '^src/(pipeline|shared|adapters)/' },
      to: { path: '^src/(modules|infra)/' },
    },
    {
      name: 'vault-wiring-only-in-composition-root',
      comment: 'Only app.js, server.js and seed.js may wire the vault into the Consent Module.',
      severity: 'error',
      from: { path: '^src/', pathNot: '^src/(app|server|seed)\\.js$|^src/modules/consent/' },
      to: { path: '^src/modules/consent/' },
    },
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
  ],
  options: { doNotFollow: { path: 'node_modules' }, includeOnly: '^src/', moduleSystems: ['es6'] },
};
