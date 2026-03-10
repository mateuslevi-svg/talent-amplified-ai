export interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  area: string;
  type: string;
  level: string;
  salaryRange: string;
  description: string;
  responsibilities: string[];
  requirements: string[];
  skills: string[];
  publishedAt: string;
  applicants: number;
}

export const AREAS = [
  "Tecnologia",
  "Marketing",
  "Vendas",
  "Recursos Humanos",
  "Financeiro",
  "Operações",
  "Design",
  "Jurídico",
];

export const CITIES = [
  "São Paulo, SP",
  "Rio de Janeiro, RJ",
  "Belo Horizonte, MG",
  "Curitiba, PR",
  "Porto Alegre, RS",
  "Remoto",
];

export const MOCK_JOBS: Job[] = [
  {
    id: "1",
    title: "Desenvolvedor(a) Full Stack Sênior",
    company: "TechNova Brasil",
    location: "São Paulo, SP",
    area: "Tecnologia",
    type: "CLT",
    level: "Sênior",
    salaryRange: "R$ 12.000 — R$ 18.000",
    description: "Buscamos um(a) desenvolvedor(a) full stack sênior para liderar a construção de novos produtos digitais, trabalhando com uma stack moderna e equipe multidisciplinar.",
    responsibilities: [
      "Desenvolver e manter aplicações web escaláveis",
      "Liderar decisões de arquitetura técnica",
      "Mentorar desenvolvedores júnior e pleno",
      "Participar de code reviews e definir padrões de qualidade",
    ],
    requirements: [
      "5+ anos de experiência com desenvolvimento web",
      "Experiência com React e Node.js",
      "Conhecimento em bancos de dados relacionais e NoSQL",
      "Inglês intermediário",
    ],
    skills: ["React", "Node.js", "TypeScript", "PostgreSQL", "AWS"],
    publishedAt: "2026-03-08",
    applicants: 47,
  },
  {
    id: "2",
    title: "Analista de Marketing Digital",
    company: "Grupo Amplifica",
    location: "Remoto",
    area: "Marketing",
    type: "CLT",
    level: "Pleno",
    salaryRange: "R$ 6.000 — R$ 9.000",
    description: "Procuramos um(a) analista de marketing digital para planejar e executar campanhas de performance, gestão de redes sociais e análise de métricas.",
    responsibilities: [
      "Planejar e executar campanhas de mídia paga",
      "Gerenciar redes sociais e produção de conteúdo",
      "Analisar métricas e gerar relatórios de performance",
      "Otimizar funis de conversão",
    ],
    requirements: [
      "3+ anos de experiência em marketing digital",
      "Experiência com Google Ads e Meta Ads",
      "Conhecimento em SEO e analytics",
    ],
    skills: ["Google Ads", "Meta Ads", "SEO", "Google Analytics", "Copywriting"],
    publishedAt: "2026-03-07",
    applicants: 92,
  },
  {
    id: "3",
    title: "UX/UI Designer",
    company: "DesignLab",
    location: "Curitiba, PR",
    area: "Design",
    type: "PJ",
    level: "Pleno",
    salaryRange: "R$ 8.000 — R$ 12.000",
    description: "Estamos em busca de um(a) designer de produto para criar experiências digitais memoráveis, com foco em pesquisa de usuário e design de interfaces.",
    responsibilities: [
      "Conduzir pesquisas com usuários",
      "Criar wireframes, protótipos e interfaces de alta fidelidade",
      "Colaborar com equipes de engenharia e produto",
      "Manter e evoluir o design system",
    ],
    requirements: [
      "3+ anos de experiência em UX/UI Design",
      "Domínio de Figma",
      "Portfólio demonstrando processo de design",
    ],
    skills: ["Figma", "Design System", "Pesquisa UX", "Prototipagem", "Acessibilidade"],
    publishedAt: "2026-03-06",
    applicants: 34,
  },
  {
    id: "4",
    title: "Gerente de Vendas B2B",
    company: "SalesForce Brasil",
    location: "Rio de Janeiro, RJ",
    area: "Vendas",
    type: "CLT",
    level: "Sênior",
    salaryRange: "R$ 15.000 — R$ 22.000",
    description: "Buscamos um(a) gerente de vendas B2B para liderar a equipe comercial e expandir a carteira de clientes corporativos em todo o Brasil.",
    responsibilities: [
      "Liderar equipe de vendas com metas agressivas",
      "Desenvolver estratégias de prospecção e fechamento",
      "Gerenciar pipeline de vendas no CRM",
      "Negociar contratos de grande porte",
    ],
    requirements: [
      "7+ anos em vendas B2B",
      "Experiência liderando equipes comerciais",
      "Histórico comprovado de superação de metas",
    ],
    skills: ["Vendas B2B", "CRM", "Negociação", "Liderança", "Prospecção"],
    publishedAt: "2026-03-05",
    applicants: 23,
  },
  {
    id: "5",
    title: "Analista de Recursos Humanos",
    company: "PeopleFirst",
    location: "Belo Horizonte, MG",
    area: "Recursos Humanos",
    type: "CLT",
    level: "Júnior",
    salaryRange: "R$ 3.500 — R$ 5.000",
    description: "Oportunidade para profissional de RH que deseja atuar em recrutamento e seleção, treinamento e desenvolvimento organizacional.",
    responsibilities: [
      "Conduzir processos seletivos completos",
      "Organizar treinamentos e onboarding",
      "Apoiar ações de clima organizacional",
      "Manter indicadores de RH atualizados",
    ],
    requirements: [
      "Formação em Psicologia, Administração ou áreas correlatas",
      "1+ ano de experiência em RH",
      "Conhecimento em ferramentas de recrutamento",
    ],
    skills: ["Recrutamento", "Seleção", "Treinamento", "Excel", "Comunicação"],
    publishedAt: "2026-03-04",
    applicants: 156,
  },
  {
    id: "6",
    title: "Engenheiro(a) de Dados",
    company: "DataStream",
    location: "Porto Alegre, RS",
    area: "Tecnologia",
    type: "CLT",
    level: "Pleno",
    salaryRange: "R$ 10.000 — R$ 15.000",
    description: "Buscamos engenheiro(a) de dados para construir e manter pipelines de dados robustos, garantindo qualidade e disponibilidade dos dados para toda a organização.",
    responsibilities: [
      "Projetar e manter pipelines de ETL/ELT",
      "Modelar data warehouses e data lakes",
      "Garantir qualidade e governança dos dados",
      "Otimizar performance de queries complexas",
    ],
    requirements: [
      "3+ anos de experiência com engenharia de dados",
      "Python e SQL avançado",
      "Experiência com ferramentas de orquestração (Airflow, dbt)",
    ],
    skills: ["Python", "SQL", "Airflow", "dbt", "BigQuery"],
    publishedAt: "2026-03-03",
    applicants: 28,
  },
];
