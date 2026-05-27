import { useMutation } from '@tanstack/react-query';
import { simulatePurchase, SimulationRequest, SimulationResponse } from '@/api/purchase';
import { toast } from 'sonner';

export function usePurchaseSimulation() {
    return useMutation<SimulationResponse, Error, SimulationRequest>({
        mutationFn: (data: SimulationRequest) => simulatePurchase(data),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        onError: (error: any) => {
            console.error('Simulation error:', error);
            const message = error?.response?.data?.detail || error?.response?.data?.message || 'Falha ao simular custos.';
            toast.error(`Erro na Simulação: ${message}`);
        },
    });
}
