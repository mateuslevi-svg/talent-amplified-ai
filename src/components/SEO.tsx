import { Helmet } from "react-helmet-async";

interface SEOProps {
  title?: string;
  description?: string;
  canonical?: string;
  ogImage?: string;
  ogType?: "website" | "article" | "job_posting";
  schema?: any;
}

const SEO = ({
  title,
  description,
  canonical,
  ogImage = "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/9594db36-1a70-4ac8-ab35-eeafbe4e3575/id-preview-e93be8f1--671280d7-fb33-4bec-8aab-5e0871b493fc.lovable.app-1773849327091.png",
  ogType = "website",
  schema,
}: SEOProps) => {
  const siteName = "Amplify Talentos";
  const fullTitle = title ? `${title} | ${siteName}` : `${siteName} | Plataforma de Recrutamento e Seleção com IA`;
  const fullDescription = description || "Plataforma inteligente de recrutamento e seleção com IA. Gerencie vagas, candidatos, pipeline ATS e avaliações automáticas em um só lugar.";
  const url = typeof window !== 'undefined' ? window.location.href : "https://amplifytalentos.com.br";
  const canonicalUrl = canonical || url;

  return (
    <Helmet>
      {/* Basic Metadata */}
      <title>{fullTitle}</title>
      <meta name="description" content={fullDescription} />
      <meta name="keywords" content="recrutamento e seleção, ATS, plataforma de vagas, RH com IA, software de recrutamento, pipeline ATS, inteligência artificial para RH, gestão de candidatos, banco de talentos, recrutamento inteligente" />
      <link rel="canonical" href={canonicalUrl} />

      {/* Open Graph */}
      <meta property="og:site_name" content={siteName} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={fullDescription} />
      <meta property="og:image" content={ogImage} />
      <meta property="og:url" content={url} />
      <meta property="og:type" content={ogType} />

      {/* Twitter */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={fullDescription} />
      <meta name="twitter:image" content={ogImage} />

      {/* Structured Data */}
      {schema && (
        <script type="application/ld+json">
          {JSON.stringify(schema)}
        </script>
      )}
    </Helmet>
  );
};

export default SEO;
