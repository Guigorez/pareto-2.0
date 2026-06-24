import { FinancialPosting } from "@/types/finance";
import { format, addDays, subDays } from "date-fns";

const today = new Date();

export const mockPostings: FinancialPosting[] = [
    {
        id: 1,
        title: "Aluguel Galpão Logístico",
        amount: 15000.0,
        due_date: format(subDays(today, 2), "yyyy-MM-dd"), // Overdue
        status: "pending",
        type: "payable",
        category_id: null,
        beneficiary: "Imóveis Corporativos S.A.",
        created_at: format(subDays(today, 10), "yyyy-MM-dd"),
        updated_at: format(subDays(today, 10), "yyyy-MM-dd"),
        attachments: [],
    },
    {
        id: 2,
        title: "Fornecedor: Embalagens Premium",
        amount: 8450.0,
        due_date: format(today, "yyyy-MM-dd"), // Today
        status: "pending",
        type: "payable",
        category_id: null,
        beneficiary: "PackCorp Brasil",
        created_at: format(subDays(today, 5), "yyyy-MM-dd"),
        updated_at: format(subDays(today, 5), "yyyy-MM-dd"),
        attachments: [],
    },
    {
        id: 3,
        title: "Marketing Ads (Google/Meta)",
        amount: 12000.0,
        due_date: format(addDays(today, 1), "yyyy-MM-dd"), // Tomorrow
        status: "pending",
        type: "payable",
        category_id: null,
        beneficiary: "Google Brasil",
        created_at: format(subDays(today, 2), "yyyy-MM-dd"),
        updated_at: format(subDays(today, 2), "yyyy-MM-dd"),
        attachments: [],
    },
    {
        id: 4,
        title: "Folha de Pagamento - Equipe",
        amount: 45000.0,
        due_date: format(addDays(today, 5), "yyyy-MM-dd"), // Upcoming
        status: "pending",
        type: "payable",
        category_id: null,
        beneficiary: "Colaboradores",
        created_at: format(today, "yyyy-MM-dd"),
        updated_at: format(today, "yyyy-MM-dd"),
        attachments: [],
    },
    {
        id: 5,
        title: "Impostos Municipais (ISS)",
        amount: 3200.0,
        due_date: format(subDays(today, 5), "yyyy-MM-dd"),
        status: "paid",
        payment_date: format(subDays(today, 5), "yyyy-MM-dd"),
        type: "payable",
        category_id: null,
        beneficiary: "Prefeitura",
        created_at: format(subDays(today, 15), "yyyy-MM-dd"),
        updated_at: format(subDays(today, 5), "yyyy-MM-dd"),
        attachments: [],
    },
    {
        id: 6,
        title: "Manutenção Ar Condicionado",
        amount: 850.0,
        due_date: format(today, "yyyy-MM-dd"),
        status: "pending",
        type: "payable",
        category_id: null,
        beneficiary: "ClimaTech Serviços",
        created_at: format(subDays(today, 2), "yyyy-MM-dd"),
        updated_at: format(subDays(today, 2), "yyyy-MM-dd"),
        attachments: [],
    },
    {
        id: 7,
        title: "Software ERP",
        amount: 1200.0,
        due_date: format(addDays(today, 10), "yyyy-MM-dd"),
        status: "pending",
        type: "payable",
        category_id: null,
        beneficiary: "TechSolutions LTDA",
        created_at: format(today, "yyyy-MM-dd"),
        updated_at: format(today, "yyyy-MM-dd"),
        attachments: [],
    }
];
