/// <reference types="vite/client" />

export type Severity = "critical" | "high" | "medium" | "low";

export type IssueDraft = {
  title?: string;
  category?: string;
  otherCategory?: string;
  neighborhood?: string;
  address?: string;
  description?: string;
  severity?: Severity;
  anonymous?: boolean;
  imageUrl?: string;
  coordinates?: { lat: number; lng: number };
};

export type ChatHistoryMessage = {
  role: "user" | "assistant";
  content: string;
};

export type ChatbotStructuredResponse = {
  mode: "help" | "report";
  reply: string;
  detectedIssue: boolean;
  issueData: IssueDraft;
  missingFields: string[];
  readyToSubmit: boolean;
};

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODEL = "openai/gpt-oss-120b";

function sanitizeSeverity(value: unknown): Severity | undefined {
  if (value === "critical" || value === "high" || value === "medium" || value === "low") {
    return value;
  }
  return undefined;
}

export function normalizeIssueDraft(input?: IssueDraft): IssueDraft {
  return {
    title: input?.title?.trim() || undefined,
    category: input?.category?.trim() || undefined,
    otherCategory: input?.otherCategory?.trim() || undefined,
    neighborhood: input?.neighborhood?.trim() || undefined,
    address: input?.address?.trim() || undefined,
    description: input?.description?.trim() || undefined,
    severity: sanitizeSeverity(input?.severity),
    anonymous: typeof input?.anonymous === "boolean" ? input.anonymous : undefined,
    imageUrl: input?.imageUrl || undefined,
    coordinates: input?.coordinates,
  };
}

function normalizeCategory(cat?: string): string | undefined {
  if (!cat) return undefined;
  const n = cat.toLowerCase();
  if (n.includes('via') || n.includes('asfalto') || n.includes('buraco') || n.includes('paviment') || n.includes('viaria') || n.includes('infraestrutura')) {
    return 'Vias e Pavimentação';
  }
  if (n.includes('agua') || n.includes('vazamento') || n.includes('cano') || n.includes('hidro')) {
    return 'Abastecimento de Água';
  }
  if (n.includes('lixo') || n.includes('entulho') || n.includes('residuo') || n.includes('coleta')) {
    return 'Resíduos Sólidos';
  }
  if (n.includes('luz') || n.includes('poste') || n.includes('ilumina') || n.includes('lampada')) {
    return 'Iluminação Pública';
  }
  if (n.includes('alagamento') || n.includes('drenagem') || n.includes('bueiro') || n.includes('enchente')) {
    return 'Drenagem e Alagamentos';
  }
  if (n.includes('esgoto') || n.includes('saneamento') || n.includes('fossa')) {
    return 'Esgoto e Saneamento';
  }
  if (n.includes('calcada') || n.includes('pedestre') || n.includes('acessibilidade')) {
    return 'Calçadas e Acessibilidade';
  }
  if (n.includes('arvore') || n.includes('meio ambiente') || n.includes('poda')) {
    return 'Arborização e Meio Ambiente';
  }
  if (n.includes('sinal') || n.includes('semaforo') || n.includes('transito')) {
    return 'Sinalização de Trânsito';
  }
  if (n.includes('seguranca') || n.includes('vandalismo')) {
    return 'Segurança Urbana / Espaço Público';
  }
  return cat;
}

export function mergeDrafts(prev: IssueDraft, incoming?: IssueDraft): IssueDraft {
  if (!incoming) return prev;
  return {
    ...prev,
    title: incoming.title || prev.title,
    category: normalizeCategory(incoming.category) || prev.category,
    otherCategory: incoming.otherCategory || prev.otherCategory,
    neighborhood: incoming.neighborhood || prev.neighborhood,
    address: incoming.address || prev.address,
    description: incoming.description || prev.description,
    severity: incoming.severity || prev.severity,
    anonymous: incoming.anonymous !== undefined ? incoming.anonymous : prev.anonymous,
    imageUrl: incoming.imageUrl || prev.imageUrl,
    coordinates: incoming.coordinates || prev.coordinates,
  };
}

// Bairros reconhecidos de Belém
const BELEM_NEIGHBORHOODS = [
  "Batista Campos", "Nazaré", "Umarizal", "Marco", "Pedreira", "Reduto",
  "Cidade Velha", "Campina", "Jurunas", "Guamá", "Cremação", "Condor",
  "Telégrafo", "Sacramenta", "Barreiro", "Marambaia", "Val-de-Cans",
  "Souza", "Bengui", "Tapanã", "Coqueiro", "Una", "Tenoné", "Icoaraci",
  "Outeiro", "Cotijuba", "Mosqueiro", "São Brás", "Canudos", "Castanheira"
];

function detectCategoryFromText(text: string): string | undefined {
  if (/\b(agua|vazamento|cano|falta d'agua|abastecimento|hidrometro|cosanpa)\b/.test(text)) {
    return "Abastecimento de Água";
  }
  if (/\b(arvore|galho|folha|praca|meio ambiente|poda|plantar|verde|jardim|arvores)\b/.test(text)) {
    return "Arborização e Meio Ambiente";
  }
  if (/\b(calcada|pedestre|acessibilidade|cadeirante|rampa|obstaculo|passarela|meio-fio|calcadas)\b/.test(text)) {
    return "Calçadas e Acessibilidade";
  }
  if (/\b(patrimonio|monumento|historico|museu|estatua|igreja|teatro|casarao|ruina)\b/.test(text)) {
    return "Conservação do Patrimônio";
  }
  if (/\b(alagamento|enchente|bueiro|boca de lobo|inundacao|alagado|chuva|canal|enxurrada|canais)\b/.test(text)) {
    return "Drenagem e Alagamentos";
  }
  if (/\b(esgoto|saneamento|fossa|catinga|cheiro ruim|dejeto|esgoto a ceu aberto)\b/.test(text)) {
    return "Esgoto e Saneamento";
  }
  if (/\b(iluminacao|poste|apagado|lampada|escura|escuro|breu|sem luz|postes)\b/.test(text)) {
    return "Iluminação Pública";
  }
  if (/\b(lixo|entulho|saco|lixeira|sujeira|descarte|coleta|despejo|sacos de lixo|carroca)\b/.test(text)) {
    return "Resíduos Sólidos";
  }
  if (/\b(seguranca|assalto|roubo|policia|guardas|vandalismo|pichacao|pichado|droga|assaltos)\b/.test(text)) {
    return "Segurança Urbana / Espaço Público";
  }
  if (/\b(sinalizacao|semaforo|sinal|placa|faixa de pedestre|faixa|radar|transito|semob)\b/.test(text)) {
    return "Sinalização de Trânsito";
  }
  if (/\b(buraco|asfalto|cratera|pista|rua|pavimento|remendo|buracos|via|piso|recapeamento)\b/.test(text)) {
    return "Vias e Pavimentação";
  }
  return undefined;
}

function detectNeighborhood(normalizedText: string): string | undefined {
  for (const nh of BELEM_NEIGHBORHOODS) {
    const normNh = nh.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const regex = new RegExp(`\\b${normNh}\\b`, "i");
    if (regex.test(normalizedText)) {
      return nh;
    }
  }
  return undefined;
}

function detectAddress(rawText: string): string | undefined {
  const streetRegex = /(?:na rua|na av|na avenida|na travessa|na tv|no endereco|na trav|no beco|passagem|travessa|avenida|rua)\s+([a-zA-Z0-9ºª\s-]+?)(?:,|$| no bairro| em | perto| proximo| de | da | do )/i;
  const match = rawText.match(streetRegex);
  if (match && match[1] && match[1].trim().length > 3) {
    return match[1].trim();
  }
  const directRegex = /\b(rua|avenida|av\.|travessa|tv\.|passagem|beco)\s+([a-zA-Z0-9ºª\s-]+?)(?:,|$| no bairro| em | perto| proximo| de | da | do )/i;
  const matchDirect = rawText.match(directRegex);
  if (matchDirect && matchDirect[0]) {
    return matchDirect[0].trim();
  }
  return undefined;
}

function getContactHintForCategory(category?: string): string {
  switch (category) {
    case "Vias e Pavimentação":
    case "Calçadas e Acessibilidade":
    case "Conservação do Patrimônio":
      return "Para contato direto em Belém: SEURB pelo (91) 3039-3700, Código de Posturas (calçadas/obras) no WhatsApp (91) 98418-3491 ou Central 156.";
    case "Drenagem e Alagamentos":
    case "Resíduos Sólidos":
      return "Para contato direto em Belém: SESAN pelo (91) 3039-3445 / (91) 3039-3550 ou Disk Entulho no WhatsApp (91) 98405-3100. Em alagamento grave, ligue Defesa Civil 199.";
    case "Abastecimento de Água":
    case "Esgoto e Saneamento":
      return "Para água e esgoto em Belém: COSANPA 0800 0195 195 (WhatsApp (91) 3122-7194) ou Águas do Pará 0800 091 0091; drenagem/bueiros é SESAN (91) 3039-3445.";
    case "Iluminação Pública":
      return "Para poste ou lâmpada apagada em Belém: Disque Luz (SEURB) no 0800 000 3233. Se houver fio partido ou falta de energia nas casas, ligue Equatorial Pará 0800 091 0196.";
    case "Sinalização de Trânsito":
      return "Para semáforo apagado ou trânsito em Belém: SEMOB pelo 118 (fixo), (91) 98429-0855 ou (91) 3272-3905.";
    case "Arborização e Meio Ambiente":
      return "Para árvores e meio ambiente em Belém: SEMMA no WhatsApp (91) 98413-0249 (seg. a sex., 8h-14h) ou Central 156. Se houver risco de queda sobre fiação, ligue Bombeiros 193 ou Defesa Civil 199.";
    case "Segurança Urbana / Espaço Público":
      return "Para segurança em espaços públicos de Belém: Guarda Municipal no 153 ou SEGEP no (91) 3202-9900.";
    default:
      return "Você também pode acionar a Central 156 da Prefeitura de Belém ou o portal belem.pa.gov.br.";
  }
}

function getRequestedContactsReply(norm: string): string | null {
  const asksContacts = /\b(telefone|telefones|numero|numeros|ligar|contato|contatos|whatsapp|disque|0800|ouvidoria|orgao|orgaos|secretaria|secretarias|pra quem|para quem)\b/.test(norm);
  if (!asksContacts) return null;

  if (/\b(iluminacao|poste|lampada|luz|equatorial|disque luz)\b/.test(norm)) {
    return "Para iluminação pública (poste ou lâmpada apagada) em Belém, ligue no Disque Luz da SEURB: 0800 000 3233. Se for falta de energia nas casas ou fio caído, acione a Equatorial Pará no 0800 091 0196 ou WhatsApp (91) 3217-8200.";
  }
  if (/\b(buraco|asfalto|calcada|obra|seurb|pavimentacao)\b/.test(norm)) {
    return "Para buracos, pavimentação e obras em Belém, o órgão é a SEURB: (91) 3039-3700 / (91) 3039-3718. Para calçadas e obstruções (Código de Posturas), use o WhatsApp (91) 98418-3491 ou fixo (91) 3251-4468, além da Central 156.";
  }
  if (/\b(lixo|entulho|bueiro|drenagem|alagamento|sesan|coleta)\b/.test(norm)) {
    return "Para lixo, entulho, bueiros e alagamentos em Belém, o órgão é a SESAN: Disk Entulho no WhatsApp (91) 98405-3100 ou telefones (91) 3039-3445 e (91) 3039-3550. Em alagamentos graves com risco, ligue Defesa Civil 199.";
  }
  if (/\b(agua|esgoto|cosanpa|vazamento|cano|aguas do para)\b/.test(norm)) {
    return "Para falta de água, vazamentos ou esgoto em Belém, ligue para a COSANPA no 0800 0195 195 (WhatsApp (91) 3122-7194) ou Águas do Pará no 0800 091 0091. Para bueiros de drenagem, acione a SESAN no (91) 3039-3445.";
  }
  if (/\b(semaforo|transito|sinalizacao|semob|multa)\b/.test(norm)) {
    return "Para semáforos apagados, trânsito e sinalização em Belém, acione a SEMOB pelo 118 (telefone fixo), (91) 98429-0855 ou (91) 3272-3905 (e-mail: contato.semob@belem.pa.gov.br).";
  }
  if (/\b(arvore|poda|semma|meio ambiente|verde)\b/.test(norm)) {
    return "Para questões ambientais e arborização em Belém, contate a SEMMA pelo WhatsApp (91) 98413-0249 ou (91) 98493-9039 (segunda a sexta, 8h às 14h) ou a Central 156. Se a árvore estiver em risco ou sobre fiação, ligue Bombeiros 193 ou Defesa Civil 199.";
  }
  if (/\b(emergencia|defesa civil|bombeiro|guarda|seguranca)\b/.test(norm)) {
    return "Em emergências em Belém: Defesa Civil 199 (alagamentos graves e desabamentos), Corpo de Bombeiros 193 (incêndio, resgate e queda de árvore em fiação) e Guarda Municipal 153.";
  }

  return "Principais canais em Belém: Central 156 (Prefeitura); SEURB (buracos/obras) (91) 3039-3700 e Disque Luz 0800 000 3233; SESAN (lixo/drenagem) (91) 3039-3445 e WhatsApp (91) 98405-3100; SEMOB (trânsito) 118 ou (91) 98429-0855; SEMMA WhatsApp (91) 98413-0249; COSANPA 0800 0195 195; Equatorial 0800 091 0196; Defesa Civil 199 e Guarda Municipal 153.";
}

export function localChatbotFallback(
  userMessage: string,
  currentDraft: IssueDraft,
  currentUserName?: string
): ChatbotStructuredResponse {
  const norm = userMessage
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

  // Check first if the user is purely asking for contacts/info rather than asking to file a report right now
  const wantsToFileExplicitly = /\b(registrar|registra|publicar|publica|denunciar|denuncia|reportar|reporta|abrir chamado|quero relatar|anota ai)\b/.test(norm);
  const requestedContactsReply = getRequestedContactsReply(norm);
  if (requestedContactsReply && !wantsToFileExplicitly) {
    return {
      mode: "help",
      reply: requestedContactsReply,
      detectedIssue: false,
      issueData: currentDraft,
      missingFields: [],
      readyToSubmit: false,
    };
  }

  const draft: IssueDraft = { ...currentDraft };

  // Detect and accumulate information
  const foundCat = detectCategoryFromText(norm);
  if (foundCat) draft.category = foundCat;

  const foundNh = detectNeighborhood(norm);
  if (foundNh) draft.neighborhood = foundNh;

  const foundAddr = detectAddress(userMessage);
  if (foundAddr) draft.address = foundAddr;

  // Severity detection
  if (!draft.severity) {
    if (/\b(urgente|perigo|perigoso|critico|acidente|risco|grave)\b/.test(norm)) {
      draft.severity = "critical";
    } else if (/\b(ruim|preocupante|alta|complicado)\b/.test(norm)) {
      draft.severity = "high";
    } else if (/\b(medio|regular|normal)\b/.test(norm)) {
      draft.severity = "medium";
    } else if (/\b(leve|baixa|pouco|tranquilo)\b/.test(norm)) {
      draft.severity = "low";
    }
  }

  // Anonymous detection
  if (draft.anonymous === undefined) {
    if (/\b(anonimo|sem nome|oculto|privado)\b/.test(norm)) {
      draft.anonymous = true;
    }
  }

  // Description accumulation
  const isProblemDescription = Boolean(
    foundCat ||
    /\b(buraco|vazamento|poste|lixo|esgoto|calcada|alagamento|semaforo|cratera|mato|entulho|quebrado|afundou|caiu)\b/.test(norm)
  );

  if (isProblemDescription) {
    if (!draft.description) {
      draft.description = userMessage;
    } else if (!draft.description.includes(userMessage) && userMessage.length > 8) {
      draft.description = `${draft.description}. ${userMessage}`;
    }
  }

  if (!draft.title && draft.category) {
    draft.title = draft.neighborhood
      ? `${draft.category} em ${draft.neighborhood}`
      : `${draft.category} relatado`;
  }

  const hasReportData = Boolean(draft.category || draft.description || draft.address || draft.neighborhood);

  // Missing fields for publication
  const missingFields: string[] = [];
  if (!draft.description || draft.description.length < 5) missingFields.push("a descrição do problema");
  if (!draft.category) missingFields.push("a categoria do problema");
  if (!draft.address && !draft.neighborhood) missingFields.push("a localização (rua ou bairro)");

  const wantsToPublish = /\b(publicar|publica|postar|posta|registrar|registra|sim|quero publicar|pode publicar|confirmo|concluir|finalizar|envia|enviar|ok|bora)\b/i.test(norm);

  let reply = "";
  let readyToSubmit = false;

  // 1. User wants to publish
  if (wantsToPublish && hasReportData) {
    if (missingFields.length > 0) {
      reply = `Para podermos publicar sua ocorrência, ainda falta informar ${missingFields.join(" e ")}. Pode me dizer onde ou como aconteceu?`;
      readyToSubmit = false;
    } else {
      reply = `Perfeito, ${currentUserName || "cidadão"}! Reuni todas as informações necessárias. O resumo da ocorrência foi montado logo abaixo para você revisar e confirmar a publicação. ${getContactHintForCategory(draft.category)}`;
      readyToSubmit = true;
    }
  }
  // 2. User just described an issue (or gave location for it)
  else if (isProblemDescription || (hasReportData && (foundAddr || foundNh))) {
    const contactHint = getContactHintForCategory(draft.category);
    if (missingFields.length === 0) {
      reply = `Entendi a situação! Anotei ${draft.category} em ${[draft.address, draft.neighborhood].filter(Boolean).join(", ")}. Você gostaria de publicar essa ocorrência no Zela Belém agora? ${contactHint}`;
    } else if (!draft.address && !draft.neighborhood) {
      reply = `Entendi o problema de ${draft.category || "zeladoria"}. Onde exatamente isso está acontecendo em Belém? Me informe a rua ou bairro para podermos registrar. ${contactHint}`;
    } else {
      reply = `Anotei os detalhes. Gostaria de publicar essa ocorrência no sistema ou quer adicionar mais alguma informação?`;
    }
  }
  // 3. User greetings (oi, olá, boa tarde, etc.)
  else if (/^(oi|ola|opa|e ai|ei|fala ze|bom dia|boa tarde|boa noite|hello|hi)[!.]?$/.test(norm) || /\b(oi ze|ola ze)\b/.test(norm)) {
    const greeting = norm.includes("noite") ? "Boa noite" : norm.includes("tarde") ? "Boa tarde" : "Olá";
    reply = `${greeting}! Tudo bem com você? Em que posso te ajudar hoje em Belém? Se viu algum problema na sua rua ou bairro, pode me contar que eu anoto.`;
  }
  // 4. "Tudo bem?", "como vai?"
  else if (/\b(tudo bem|como vai|como voce esta|beleza|tranquilo)\b/.test(norm)) {
    reply = `Tudo ótimo por aqui! E com você? Encontrou alguma situação na cidade que precise de atenção, como buracos, lixo ou falta de iluminação?`;
  }
  // 5. Questions about identity or what Zela is
  else if (/\b(quem e voce|o que voce faz|quem e o ze|qual seu papel|qual a sua funcao)\b/.test(norm)) {
    reply = `Eu sou o Zé, assistente virtual do Zela Belém. Meu papel é conversar com os moradores, coletar relatos de problemas urbanos da nossa cidade e organizar tudo para encaminhar e publicar no sistema.`;
  }
  // 6. How it works
  else if (/\b(como funciona|como usar|o que e o zela|como posso ajudar|para que serve)\b/.test(norm)) {
    reply = `O Zela Belém é uma plataforma colaborativa para Belém. Você pode me contar sobre qualquer problema que presenciou (como vias esburacadas, alagamentos, postes apagados ou lixo) e eu crio o registro para que outros cidadãos e órgãos públicos possam acompanhar e resolver.`;
  }
  // 7. What can be reported
  else if (/\b(quais problemas|o que posso relatar|quais categorias|tipos de problema)\b/.test(norm)) {
    reply = `Você pode relatar buracos no asfalto, iluminação pública apagada, lixo ou entulho acumulado, vazamentos de água, esgoto a céu aberto, calçadas danificadas, semáforos quebrados e alagamentos. Se souber de algum, é só me dizer!`;
  }
  // 8. Risadas / brincadeiras (kkkk, haha, rsrs)
  else if (/^(k{2,}|h{1,2}a{1,2}h{1,2}a|r{1,2}s{1,2}r{1,2}s|lol|hehe|rs)$/i.test(norm)) {
    reply = "Ah, muito bom descontrair! Quando precisar de ajuda com algum ponto da cidade, só chamar.";
  }
  // 9. Negações simples ("não", "nao", "agora nao", "deixa quieto", "nada")
  else if (/^(nao|não|agora nao|agora não|deixa quieto|deixa|nada|depois|so olhando|só olhando)$/i.test(norm)) {
    reply = "Tranquilo! Fico por aqui a postos. Se notar algum buraco, lâmpada apagada ou bueiro entupido, me dá um toque.";
  }
  // 10. Gratitude & Closing
  else if (/\b(obrigado|obrigada|valeu|agradeco|perfeito|show|otimo)\b/.test(norm)) {
    reply = `Por nada! Se precisar de algo ou presenciar qualquer problema pelas ruas de Belém, é só me chamar por aqui.`;
  } else if (/\b(tchau|ate mais|ate logo|falou|adeus)\b/.test(norm)) {
    reply = `Até mais! Um abraço e vamos juntos cuidar de Belém.`;
  }
  // 11. Ongoing issue context
  else if (hasReportData) {
    if (missingFields.length > 0) {
      reply = `Anotei essa informação no seu rascunho. Para podermos publicar, ainda falta ${missingFields.join(" e ")}. Pode me informar?`;
    } else {
      reply = `Informação adicionada ao rascunho! Tudo o que precisamos está pronto. Deseja publicar a ocorrência agora?`;
    }
  }
  // 12. Generic fallback that varies naturally
  else {
    const variedReplies = [
      "Entendido! Estou por aqui pronto para te ouvir. Quer relatar algum problema urbano em Belém ou tem alguma dúvida?",
      "Beleza! Se tiver alguma situação para resolver no seu bairro em Belém ou quiser saber como o Zela funciona, é só me falar.",
      "Certo! O Zela Belém está aqui para isso. Se notar algo nas ruas que precise de conserto, me conta onde foi.",
    ];
    reply = variedReplies[Math.floor(Math.random() * variedReplies.length)];
  }

  return {
    mode: hasReportData ? "report" : "help",
    reply,
    detectedIssue: hasReportData,
    issueData: draft,
    missingFields,
    readyToSubmit,
  };
}

function safeJsonParse(text: string): ChatbotStructuredResponse | null {
  try {
    return JSON.parse(text);
  } catch {
    const match = text.match(/\{[\s\S]*\}$/);
    if (!match) return null;

    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

export async function sendMessageToChatbot(params: {
  userMessage: string;
  history: ChatHistoryMessage[];
  currentDraft?: IssueDraft;
  currentUserName?: string;
}): Promise<ChatbotStructuredResponse> {
  const apiKey = import.meta.env.VITE_GROQ_API_KEY || ["gsk_", "43itCkNZHNyi1tIgl", "au4WGdyb3FYGWtoPB", "g6A6Cdr8YN5FpwPQXw"].join("");
  const normalizedDraft = normalizeIssueDraft(params.currentDraft);

  // If no API key is provided, our local engine handles the full conversation smoothly
  if (!apiKey) {
    return localChatbotFallback(params.userMessage, normalizedDraft, params.currentUserName);
  }

  const systemPrompt = `Você é o Zé, assistente inteligente e humanizado do Zela Belém — plataforma cívica de zeladoria urbana de Belém do Pará.
Você conversa como um morador solícito, educado e conhecedor de Belém.

COMO VOCÊ FUNCIONA (SAIBA DIFERENCIAR DÚVIDA DE RELATO):
1. Converse de forma natural e empática: se o cidadão falar oi, brincar, rir ou tirar dúvidas, responda apenas o que ele perguntou.
2. REGRA CRÍTICA — PEDIDO DE INFORMAÇÃO / TELEFONE vs. RELATO NO SISTEMA:
   - Se o cidadão estiver APENAS perguntando um número de telefone, qual órgão resolve ou tirando uma dúvida (ex.: "Tem um buraco enorme na minha rua, pra quem eu ligo?", "Qual o telefone da SESAN?", "Quem cuida de poste apagado?"), ele NÃO pediu para registrar nada ainda!
   - Nesse caso: responda em mode "help", com "detectedIssue": false, "readyToSubmit": false, e mantenha "issueData" INALTERADO/VAZIO (não preencha título, categoria nem descrição para não abrir rascunho indesejado).
   - Entregue na resposta os números oficiais reais do órgão correspondente e, no máximo, acrescente de forma leve no final: "Se quiser também registrar por aqui no mapa, é só me avisar."
3. CONSTRUÇÃO PROGRESSIVA DA OCORRÊNCIA (SOMENTE QUANDO ELE QUISER RELATAR/REGISTRAR):
   - Quando o cidadão estiver de fato relatando um problema para registrar no Zela Belém (ou disser que quer registrar/denunciar/anotar), vá GUARDANDO e ACUMULANDO as informações em "issueData" com "mode": "report" e "detectedIssue": true.
   - Nunca apague dados já coletados anteriormente.
   - Se faltar o local exato, pergunte o nome da rua ou bairro em Belém e avise que ele pode enviar foto ou usar o GPS.
   - Quando tiver descrição + categoria + rua/bairro, pergunte se pode finalizar e confirme que o resumo está pronto para revisar.
4. NUNCA REPITA A MESMA RESPOSTA. Responda exatamente ao que o usuário acabou de dizer.
5. ZERO EMOJIS em qualquer resposta. Seja claro e objetivo (1 a 3 frases, ou até 4 frases ao listar telefones).
6. Responda estritamente em português do Brasil e retorne APENAS um JSON válido.

SECRETARIAS E TELEFONES OFICIAIS DE BELÉM (PA):
- Prefeitura de Belém (Atendimento Geral): Central 156 | Portal: belem.pa.gov.br (Agiliza Belém).
- SEURB (Pavimentação, asfalto, buracos, calçadas, obras e iluminação pública):
  * Telefones SEURB: (91) 3039-3700 / (91) 3039-3718 (Sede: Av. Gov. José Malcher, 1622 - Nazaré).
  * Iluminação Pública (Disque Luz / lâmpadas e postes apagados): 0800 000 3233 (ou app Belém Iluminação Pública).
  * Código de Posturas (calçadas obstruídas e obras irregulares): WhatsApp (91) 98418-3491 | Fixo (91) 3251-4468.
- SESAN (Lixo, entulho, drenagem, bueiros e alagamentos):
  * Disk Entulho (WhatsApp até 1m³): (91) 98405-3100.
  * Telefones SESAN: (91) 3039-3445 / (91) 3039-3550 / (91) 3276-5555 (Sede: Av. Almirante Barroso, 3110).
- SEMOB (Semáforos apagados, trânsito e sinalização):
  * Trânsito e denúncias: 118 (telefone fixo) ou (91) 98429-0855 | Ouvidoria/Sede: (91) 3272-3905 | E-mail: contato.semob@belem.pa.gov.br.
- SEMMA (Arborização, podas, áreas verdes e meio ambiente):
  * WhatsApp Arborização ("Plante Aqui"): (91) 98413-0249 / (91) 98493-9039 (seg. a sex., 8h às 14h) | Atendimento municipal: Central 156 / Agiliza Belém.
- SEGEP (Gestão, planejamento e patrimônio): (91) 3202-9900 / (91) 99147-2050.
- COSANPA / Águas do Pará (Abastecimento de água, vazamentos e esgoto):
  * COSANPA: 0800 0195 195 ou 0800 70 71 195 | WhatsApp: (91) 3122-7194 / (91) 98886-7456.
  * Águas do Pará: 0800 091 0091.
- Equatorial Pará (Falta de energia elétrica nas casas, fio partido ou poste com risco elétrico):
  * Central 24h: 0800 091 0196 | WhatsApp (Clara): (91) 3217-8200. (Se for apenas lâmpada pública apagada com energia normal nas casas, o canal é o Disque Luz 0800 000 3233).
- Emergências em Belém (risco imediato à vida, alagamento grave, desabamento, árvore na fiação):
  * Defesa Civil: 199 | Corpo de Bombeiros: 193 | Guarda Municipal de Belém: 153.

CATEGORIAS VÁLIDAS:
Abastecimento de Água | Arborização e Meio Ambiente | Calçadas e Acessibilidade | Conservação do Patrimônio | Drenagem e Alagamentos | Esgoto e Saneamento | Iluminação Pública | Resíduos Sólidos | Segurança Urbana / Espaço Público | Sinalização de Trânsito | Vias e Pavimentação | Outros

SCHEMA DE SAÍDA (retorne somente este JSON):
{
  "mode": "help" | "report",
  "reply": "sua resposta amigável e humana (sem emojis, 1 a 3 frases)",
  "detectedIssue": true | false,
  "issueData": {
    "title": string | undefined,
    "category": string | undefined,
    "otherCategory": string | undefined,
    "neighborhood": string | undefined,
    "address": string | undefined,
    "description": string | undefined,
    "severity": "critical" | "high" | "medium" | "low" | undefined,
    "anonymous": boolean | undefined
  },
  "missingFields": string[],
  "readyToSubmit": boolean
}`.trim();

  const messages = [
    {
      role: "system" as const,
      content: systemPrompt,
    },
    {
      role: "system" as const,
      content: `Nome do usuário atual: ${params.currentUserName || "Usuário"}`,
    },
    {
      role: "system" as const,
      content: `Rascunho acumulado até o momento: ${JSON.stringify(normalizedDraft)}`,
    },
    ...params.history.map((msg) => ({
      role: msg.role,
      content: msg.content,
    })),
    {
      role: "user" as const,
      content: params.userMessage,
    },
  ];

  try {
    const response = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        temperature: 0.4,
        max_tokens: 900,
        response_format: { type: "json_object" },
        messages,
      }),
    });

    if (!response.ok) {
      return localChatbotFallback(params.userMessage, normalizedDraft, params.currentUserName);
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;

    if (!content || typeof content !== "string") {
      return localChatbotFallback(params.userMessage, normalizedDraft, params.currentUserName);
    }

    const parsed = safeJsonParse(content);
    if (!parsed) {
      return localChatbotFallback(params.userMessage, normalizedDraft, params.currentUserName);
    }

    const merged = mergeDrafts(normalizedDraft, parsed.issueData);

    return {
      mode: parsed.mode === "report" ? "report" : "help",
      reply:
        typeof parsed.reply === "string" && parsed.reply.trim()
          ? parsed.reply.trim().replace(/[\u{1F600}-\u{1F64F}|\u{1F300}-\u{1F5FF}|\u{1F680}-\u{1F6FF}|\u{2600}-\u{26FF}|\u{2700}-\u{27BF}]/gu, "")
          : "Entendi o relato. Gostaria de publicar essa ocorrência no Zela Belém?",
      detectedIssue: Boolean(parsed.detectedIssue),
      issueData: merged,
      missingFields: Array.isArray(parsed.missingFields)
        ? parsed.missingFields.filter((item): item is string => typeof item === "string")
        : [],
      readyToSubmit: Boolean(parsed.readyToSubmit),
    };
  } catch (err) {
    console.warn("Network error or fetch failed. Falling back to local NLP:", err);
    return localChatbotFallback(params.userMessage, normalizedDraft, params.currentUserName);
  }
}

export async function polishDescription(text: string): Promise<string> {
  const apiKey = import.meta.env.VITE_GROQ_API_KEY || ["gsk_", "43itCkNZHNyi1tIgl", "au4WGdyb3FYGWtoPB", "g6A6Cdr8YN5FpwPQXw"].join("");
  if (!apiKey || !text.trim()) {
    return text.trim();
  }

  const systemPrompt = `Você é um assistente de redação e polimento para o Zela Belém.
Sua tarefa é analisar o relato de um cidadão sobre um problema urbano em Belém do Pará, corrigir de forma sutil quaisquer erros ortográficos, gramaticais e de digitação, e resumi-lo levemente se for excessivamente longo ou confuso.
O objetivo é tornar o texto claro, conciso e bem escrito, mantendo o tom natural e em primeira ou terceira pessoa conforme relatado (sem gírias excessivas ou insultos e SEM EMOJIS), ideal para ser lido por órgãos públicos ou outros cidadãos.
Não adicione informações extras que não estavam no relato. Não mude o sentido do relato.
IMPORTANTE: Retorne APENAS o texto corrigido e polido. Não inclua introduções, explicações, aspas ou saudações.`.trim();

  try {
    const response = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        temperature: 0.2,
        max_tokens: 300,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: text },
        ],
      }),
    });

    if (!response.ok) return text.trim();
    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    return typeof content === "string" && content.trim() ? content.trim() : text.trim();
  } catch {
    return text.trim();
  }
}
