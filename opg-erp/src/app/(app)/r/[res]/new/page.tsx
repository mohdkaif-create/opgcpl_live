import ResourceFormPage from "../../ResourceFormPage";
export default async function Page({ params }: { params: Promise<{ res: string }> }) { const { res } = await params; return <ResourceFormPage res={res} id={null} />; }
