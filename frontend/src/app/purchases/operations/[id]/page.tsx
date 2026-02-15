import OperationDetail from '@/components/modules/purchases/OperationDetail';

interface Props {
    params: Promise<{
        id: string;
    }>;
}

export default async function OperationDetailPage({ params }: Props) {
    const { id } = await params;
    return <OperationDetail operationId={parseInt(id)} />;
}
