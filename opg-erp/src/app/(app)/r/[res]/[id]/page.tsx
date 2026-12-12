import ResourceFormPage from "../../ResourceFormPage";
export default async function Page({ params }: { params: Promise<{ res: string; id: string }> }) { const { res, id } = await params; return <ResourceFormPage res={res} id={id} />; }
