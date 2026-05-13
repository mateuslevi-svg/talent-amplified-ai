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
  ogImage = "https://amplifytalentos.com.br/og-image.png?v=5",
  ogType = "website",
  schema,
}: SEOProps) => {
  const siteName = "Amplify Talentos";
  const defaultTitle = `${siteName} | Plataforma de Recrutamento e Seleção com IA`;
  const fullTitle = title ? `${title} | ${siteName}` : defaultTitle;
  const fullDescription = description || "Automatize recrutamento e seleção com IA. Gerencie vagas, candidatos, pipeline ATS, avaliações inteligentes e processos seletivos em uma única plataforma.";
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
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content="Amplify Talentos - Recrutamento e Seleção com Inteligência Artificial" />
      <meta property="og:url" content={url} />
      <meta property="og:type" content={ogType} />

      {/* Twitter */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={fullDescription} />
      <meta name="twitter:image" content={ogImage} />

      {/* Structured Data */}
      <script type="application/ld+json">
        {JSON.stringify({
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebSite",
              "name": siteName,
              "url": "https://amplifytalentos.com.br",
              "potentialAction": {
                "@type": "SearchAction",
                "target": {
                  "@type": "EntryPoint",
                  "urlTemplate": "https://amplifytalentos.com.br/?q={search_term_string}"
                },
                "query-input": "required name=search_term_string"
              }
            },
            schema || {
              "@type": "Organization",
              "name": siteName,
              "url": "https://amplifytalentos.com.br",
              "logo": "https://amplifytalentos.com.br/favicon-512.png?v=5",
              "description": "Plataforma de Recrutamento e Selecao com Inteligencia Artificial"
            }
          ]
        })}
      </script>
      {schema && schema["@type"] !== "Organization" && schema["@type"] !== "WebSite" && (
        <script type="application/ld+json">
          {JSON.stringify(schema)}
        </script>
      )}
    </Helmet>
  );
};

export default SEO;
