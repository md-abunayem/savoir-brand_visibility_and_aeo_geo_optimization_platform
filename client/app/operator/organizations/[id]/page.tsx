import { OrganizationDetail } from "../../../../components/organization-detail";

export default async function OrganizationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <OrganizationDetail key={id} id={id} />;
}
