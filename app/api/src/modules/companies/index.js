// Companies Module. Owns: companies, company_members.
export function createCompaniesModule({ store }) {
  const companies = () => store.collection('companies');
  const service = {
    getCompany: (id) => companies().findOne({ _id: id }),
    markFirstJobPosted: (id) => companies().updateOne({ _id: id }, { $set: { firstJobPosted: true } }),
    listCompanies: () => companies().find({}),
  };
  return { name: 'companies', service, router: null, indexes: [] };
}
