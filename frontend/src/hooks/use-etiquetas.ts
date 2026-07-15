import { useMutation } from "@tanstack/react-query";
import api from "@/services/api";

interface ExportEtiquetasParams {
  file: File;
}

export const useExportEtiquetas = () => {
  return useMutation({
    mutationFn: async ({ file }: ExportEtiquetasParams) => {
      const formData = new FormData();
      formData.append("file", file);

      let response;
      try {
        response = await api.post("/purchase/etiquetas/exportar", formData, {
          headers: {
            "Content-Type": "multipart/form-data",
          },
        });
      } catch (error: any) {
        if (error.response?.data) {
          throw new Error(error.response.data.detail || "Erro desconhecido do servidor");
        }
        throw error;
      }

      return { 
        success: true, 
        totalUploaded: response.data.total_uploaded,
        totalRecords: response.data.total_records,
        missingIds: response.data.missing_ids || [],
        duplicateIds: response.data.duplicate_ids || [],
        recycledIds: response.data.recycled_ids || [],
        records: response.data.records 
      };
    },
  });
};
