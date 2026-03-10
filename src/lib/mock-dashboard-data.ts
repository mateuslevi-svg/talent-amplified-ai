export const KPI_DATA = {
  vagasAbertas: 24,
  totalCandidatos: 847,
  tempoMedioContratacao: 18,
  taxaConversao: 12.4,
};

export const VAGAS_POR_MES = [
  { mes: "Out", vagas: 8 },
  { mes: "Nov", vagas: 14 },
  { mes: "Dez", vagas: 11 },
  { mes: "Jan", vagas: 19 },
  { mes: "Fev", vagas: 22 },
  { mes: "Mar", vagas: 24 },
];

export const CANDIDATOS_POR_MES = [
  { mes: "Out", candidatos: 210 },
  { mes: "Nov", candidatos: 340 },
  { mes: "Dez", candidatos: 290 },
  { mes: "Jan", candidatos: 520 },
  { mes: "Fev", candidatos: 680 },
  { mes: "Mar", candidatos: 847 },
];

export const TEMPO_MEDIO_POR_MES = [
  { mes: "Out", dias: 28 },
  { mes: "Nov", dias: 24 },
  { mes: "Dez", dias: 22 },
  { mes: "Jan", dias: 20 },
  { mes: "Fev", dias: 19 },
  { mes: "Mar", dias: 18 },
];

export const CONVERSAO_POR_MES = [
  { mes: "Out", taxa: 8.2 },
  { mes: "Nov", taxa: 9.5 },
  { mes: "Dez", taxa: 10.1 },
  { mes: "Jan", taxa: 11.0 },
  { mes: "Fev", taxa: 11.8 },
  { mes: "Mar", taxa: 12.4 },
];

export const CANDIDATOS_POR_VAGA = [
  { vaga: "Dev Full Stack Sênior", candidatos: 47, area: "Tecnologia" },
  { vaga: "Analista Marketing Digital", candidatos: 92, area: "Marketing" },
  { vaga: "UX/UI Designer", candidatos: 34, area: "Design" },
  { vaga: "Gerente de Vendas B2B", candidatos: 23, area: "Vendas" },
  { vaga: "Analista de RH", candidatos: 156, area: "Recursos Humanos" },
  { vaga: "Engenheiro(a) de Dados", candidatos: 28, area: "Tecnologia" },
];

export const RANKING_TALENTOS = [
  { nome: "Ana Carolina Silva", score: 96, vaga: "Dev Full Stack Sênior", habilidades: ["React", "Node.js", "TypeScript"] },
  { nome: "João Pedro Mendes", score: 92, vaga: "Dev Full Stack Sênior", habilidades: ["React", "Python", "AWS"] },
  { nome: "Maria Fernanda Costa", score: 89, vaga: "Analista Marketing Digital", habilidades: ["Google Ads", "SEO", "Analytics"] },
  { nome: "Lucas Oliveira Santos", score: 87, vaga: "Engenheiro(a) de Dados", habilidades: ["Python", "SQL", "Airflow"] },
  { nome: "Beatriz Almeida", score: 85, vaga: "UX/UI Designer", habilidades: ["Figma", "Design System", "Pesquisa UX"] },
  { nome: "Rafael Souza Lima", score: 81, vaga: "Gerente de Vendas B2B", habilidades: ["Vendas B2B", "CRM", "Negociação"] },
  { nome: "Camila Rodrigues", score: 78, vaga: "Analista de RH", habilidades: ["Recrutamento", "Seleção", "Excel"] },
  { nome: "Thiago Nascimento", score: 75, vaga: "Dev Full Stack Sênior", habilidades: ["Vue.js", "Node.js", "MongoDB"] },
];

export const PIPELINE_STATUS = [
  { etapa: "Candidatura", count: 380 },
  { etapa: "Triagem IA", count: 245 },
  { etapa: "Análise RH", count: 120 },
  { etapa: "Teste Técnico", count: 68 },
  { etapa: "Entrevista", count: 35 },
  { etapa: "Proposta", count: 12 },
  { etapa: "Contratado", count: 8 },
];
