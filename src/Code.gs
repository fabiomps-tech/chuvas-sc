/**
 * ============================================================================
 * Pluviometria CEMADEN — São Carlos (SP)
 * Backend Google Apps Script (Web App + Google Sheets)
 * ============================================================================
 * Coleta diária de dados pluviométricos do CEMADEN exclusivamente para o
 * município de São Carlos (Código IBGE: 3548906), persistência em planilha
 * Google Sheets e API interna para o painel interativo (Index.html).
 */

/**
 * Token opcional da Plataforma de Entrega de Dados (PED) oficial do CEMADEN.
 * - Deixe vazio ('') para usar o endpoint público interativo (padrão).
 * - Preencha com seu token para alternar automaticamente para a API oficial PED.
 */
const PED_TOKEN = '';

/**
 * Configurações gerais da aplicação.
 */
const CONFIG = {
  COD_IBGE_SAO_CARLOS: '3548906',
  MUNICIPIO_ALVO: 'São Carlos',
  UF_ALVO: 'SP',
  TIMEZONE: 'America/Sao_Paulo',
  URL_PUBLICA_CEMADEN: 'https://resources.cemaden.gov.br/graficos/interativo/getJson2.php?uf=SP',
  URL_PED_CEMADEN: 'https://sws.cemaden.gov.br/PED/rest/pcds-acum/acumulados-recentes?codibge=3548906',
  URL_GRAFICO_BASE: 'https://resources.cemaden.gov.br/graficos/interativo/grafico_CEMADEN.php?idpcd=',
  URL_HORARIO_CEMADEN_BASE: 'https://mapservices.cemaden.gov.br/MapaInterativoWS/resources/horario/',
  JANELA_HORAS_CEMADEN: 120,
  ABA_HISTORICO: 'Historico_Diario',
  ABA_ULTIMA_COLETA: 'Ultima_Coleta',
  HORA_GATILHO_DIARIO: 23,
  DIAS_PADRAO_DASHBOARD: 30,
  IDADE_MAXIMA_COLETA_MINUTOS: 15
};

/**
 * Cabeçalhos padrão das abas no Google Sheets.
 */
const CABECALHOS = [
  'Data_Coleta',
  'Timestamp_Coleta',
  'ID_Estacao',
  'Nome_Estacao',
  'Municipio',
  'UF',
  'Cod_IBGE',
  'Latitude',
  'Longitude',
  'Acumulado_24h_mm',
  'Data_Hora_Medicao',
  'Fonte_Dados'
];

/**
 * Coordenada central de São Carlos (SP) para fallback final.
 */
const CENTRO_SAO_CARLOS = { lat: -22.0174, lon: -47.8908 };

/**
 * Mapa de fallback de coordenadas para as estações de São Carlos quando
 * o endpoint público (getJson2.php) não retornar latitude/longitude.
 */
const COORDENADAS_FALLBACK_SAO_CARLOS = {
  porId: {
    '7273': { lat: -22.031, lon: -47.87 },   // Jardim São Paulo (354890601A)
    '7274': { lat: -21.997, lon: -47.892 },  // Cidade Jardim (354890602A)
    '7275': { lat: -21.8955, lon: -47.8913 } // Água Vermelha
  },
  porNome: {
    'JARDIM SAO PAULO': { lat: -22.031, lon: -47.87 },
    'CIDADE JARDIM': { lat: -21.997, lon: -47.892 },
    'AGUA VERMELHA': { lat: -21.8955, lon: -47.8913 }
  }
};

/**
 * Histórico diário oficial de Novembro/2026 (mm, soma 00:00–23:59 por estação)
 * consolidado do CSV CEMADEN de São Carlos/SP para exibição inicial do painel.
 */
const DADOS_NOVEMBRO_2026_ANEXO = [
  { data: '2026-11-01', cidadeJardim: 0,    jardimSaoPaulo: 0 },
  { data: '2026-11-02', cidadeJardim: 21.6, jardimSaoPaulo: 24.4 },
  { data: '2026-11-03', cidadeJardim: 0.2,  jardimSaoPaulo: 0 },
  { data: '2026-11-04', cidadeJardim: 0,    jardimSaoPaulo: 0 },
  { data: '2026-11-05', cidadeJardim: 0,    jardimSaoPaulo: 0.6 },
  { data: '2026-11-06', cidadeJardim: 0,    jardimSaoPaulo: 0.2 },
  { data: '2026-11-07', cidadeJardim: 17.2, jardimSaoPaulo: 6.6 },
  { data: '2026-11-08', cidadeJardim: 1.2,  jardimSaoPaulo: 4.4 },
  { data: '2026-11-09', cidadeJardim: 0,    jardimSaoPaulo: 0 },
  { data: '2026-11-10', cidadeJardim: 0,    jardimSaoPaulo: 0 },
  { data: '2026-11-11', cidadeJardim: 0,    jardimSaoPaulo: 0 },
  { data: '2026-11-12', cidadeJardim: 0,    jardimSaoPaulo: 0.2 },
  { data: '2026-11-13', cidadeJardim: 0,    jardimSaoPaulo: 0 },
  { data: '2026-11-14', cidadeJardim: 0,    jardimSaoPaulo: 0 },
  { data: '2026-11-15', cidadeJardim: 75.0, jardimSaoPaulo: 17.6 },
  { data: '2026-11-16', cidadeJardim: 0.2,  jardimSaoPaulo: 0.2 },
  { data: '2026-11-17', cidadeJardim: 0,    jardimSaoPaulo: 0 },
  { data: '2026-11-18', cidadeJardim: 44.6, jardimSaoPaulo: 44.0 },
  { data: '2026-11-19', cidadeJardim: 4.4,  jardimSaoPaulo: 3.2 },
  { data: '2026-11-20', cidadeJardim: 0,    jardimSaoPaulo: 0 },
  { data: '2026-11-21', cidadeJardim: 19.0, jardimSaoPaulo: 29.6 },
  { data: '2026-11-22', cidadeJardim: 0,    jardimSaoPaulo: 0.2 },
  { data: '2026-11-23', cidadeJardim: 5.4,  jardimSaoPaulo: 9.2 },
  { data: '2026-11-24', cidadeJardim: 1.6,  jardimSaoPaulo: 22.0 },
  { data: '2026-11-25', cidadeJardim: 66.8, jardimSaoPaulo: 125.4 },
  { data: '2026-11-26', cidadeJardim: 0,    jardimSaoPaulo: 0 },
  { data: '2026-11-27', cidadeJardim: 1.8,  jardimSaoPaulo: 1.6 },
  { data: '2026-11-28', cidadeJardim: 2.8,  jardimSaoPaulo: 2.4 },
  { data: '2026-11-29', cidadeJardim: 13.6, jardimSaoPaulo: 5.2 },
  { data: '2026-11-30', cidadeJardim: 41.6, jardimSaoPaulo: 37.2 }
];

/* ============================================================================
 * ENTRADAS PRINCIPAIS DO APPS SCRIPT (WEB APP E PLANILHA)
 * ============================================================================ */

/**
 * Renderiza o painel Web App ao acessar a URL publicada.
 */
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Pluviometria CEMADEN — São Carlos (SP)')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Cria menu personalizado ao abrir a planilha Google Sheets vinculada.
 */
function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('CEMADEN São Carlos')
      .addItem('Configurar Projeto e Gatilho (23h)', 'configurarProjeto')
      .addItem('Coletar Dados Agora', 'coletarDadosCemaden')
      .addToUi();
  } catch (erro) {
    Logger.log('Aviso ao criar menu da planilha: ' + erro.message);
  }
}

/**
 * Inicializa as abas na planilha, executa a primeira coleta e configura o
 * gatilho automático diário às 23h (removendo gatilhos duplicados antes).
 *
 * @return {Object} Resumo da configuração realizada.
 */
function configurarProjeto() {
  garantirEstruturaPlanilha_();

  // Remove gatilhos anteriores da função de coleta para evitar duplicidade
  const gatilhosExistentes = ScriptApp.getProjectTriggers();
  let gatilhosRemovidos = 0;

  for (let i = 0; i < gatilhosExistentes.length; i++) {
    if (gatilhosExistentes[i].getHandlerFunction() === 'coletarDadosCemaden') {
      ScriptApp.deleteTrigger(gatilhosExistentes[i]);
      gatilhosRemovidos++;
    }
  }

  // Cria novo gatilho diário às 23h no fuso de São Paulo
  ScriptApp.newTrigger('coletarDadosCemaden')
    .timeBased()
    .everyDays(1)
    .atHour(CONFIG.HORA_GATILHO_DIARIO)
    .inTimezone(CONFIG.TIMEZONE)
    .create();

  const resultadoColeta = coletarDadosCemaden();

  return {
    sucesso: true,
    mensagem: 'Projeto configurado com sucesso. Gatilho diário ativado para as 23h.',
    gatilhosRemovidos: gatilhosRemovidos,
    primeiraColeta: resultadoColeta
  };
}

/* ============================================================================
 * COLETA NO CEMADEN E PERSISTÊNCIA NO GOOGLE SHEETS
 * ============================================================================ */

/**
 * Coleta os dados mais recentes do CEMADEN para São Carlos (SP), atualiza a aba
 * Ultima_Coleta e grava/substitui os registros do dia em Historico_Diario.
 *
 * @return {Object} Resumo da coleta executada.
 */
function coletarDadosCemaden() {
  const lock = LockService.getScriptLock();
  const bloqueioObtido = lock.tryLock(25000);

  if (!bloqueioObtido) {
    throw new Error('Já existe uma coleta em andamento. Aguarde alguns segundos e tente novamente.');
  }

  try {
    const estrutura = garantirEstruturaPlanilha_();
    const agora = new Date();
    const dataIso = Utilities.formatDate(agora, CONFIG.TIMEZONE, 'yyyy-MM-dd');
    const timestampIso = Utilities.formatDate(agora, CONFIG.TIMEZONE, "yyyy-MM-dd'T'HH:mm:ssXXX");

    const respostaCemaden = buscarDadosCemaden_();
    const registrosBrutos = extrairListaRegistros_(respostaCemaden.payload);

    // Filtro geográfico estrito para São Carlos (IBGE 3548906)
    const filtrados = registrosBrutos.filter(ehEstacaoSaoCarlos_);

    if (filtrados.length === 0) {
      throw new Error(
        'Nenhuma estação de São Carlos (IBGE 3548906) foi encontrada na resposta da fonte ' +
        respostaCemaden.fonte + '.'
      );
    }

    const registrosNormalizados = filtrados.map(function (item) {
      return normalizarRegistroEstacao_(item, dataIso, timestampIso, respostaCemaden.fonte);
    });

    // Ordena por acumulado 24h (maior -> menor) e desempata por nome
    registrosNormalizados.sort(function (a, b) {
      if (b.acumulado24h !== a.acumulado24h) {
        return b.acumulado24h - a.acumulado24h;
      }
      return a.nome.localeCompare(b.nome, 'pt-BR');
    });

    atualizarUltimaColeta_(estrutura.abaUltima, registrosNormalizados);

    construirMapaInativas_(registrosNormalizados, agora);
    const estacoesAtivas = registrosNormalizados.filter(function (e) {
      return !e.inativa && e.id;
    });

    let historicoSincronizadoPorHorario = false;
    try {
      const resHorarios = buscarSeriesHorariasCemaden_(estacoesAtivas);
      if (resHorarios.totalSucesso > 0) {
        sincronizarHistoricoPorHorario_(
          estrutura.abaHistorico,
          registrosNormalizados,
          resHorarios.porDiaHoraEstacao,
          agora
        );
        historicoSincronizadoPorHorario = true;
      }
    } catch (erroHorario) {
      Logger.log('Aviso ao sincronizar histórico por horário: ' + erroHorario.message);
    }

    if (!historicoSincronizadoPorHorario) {
      const baseFallbackHistorico = estacoesAtivas.length > 0 ? estacoesAtivas : registrosNormalizados;
      atualizarHistoricoDiario_(estrutura.abaHistorico, dataIso, baseFallbackHistorico);
    }

    SpreadsheetApp.flush();

    return {
      sucesso: true,
      dataColeta: dataIso,
      timestampColeta: timestampIso,
      fonte: respostaCemaden.fonte,
      totalEstacoes: registrosNormalizados.length
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Consulta o endpoint oficial PED (quando PED_TOKEN estiver preenchido)
 * ou o endpoint público do CEMADEN.
 *
 * @return {{ fonte: string, payload: * }}
 */
function buscarDadosCemaden_() {
  const token = typeof PED_TOKEN === 'string' ? PED_TOKEN.trim() : '';
  const usarPed = token.length > 0;
  const url = usarPed ? CONFIG.URL_PED_CEMADEN : CONFIG.URL_PUBLICA_CEMADEN;
  const nomeFonte = usarPed ? 'CEMADEN_PED_API' : 'CEMADEN_PUBLICO_SP';

  const opcoes = {
    method: 'get',
    muteHttpExceptions: true,
    followRedirects: true,
    headers: {
      Accept: 'application/json'
    }
  };

  if (usarPed) {
    opcoes.headers.token = token;
  }

  if (cemadenForaDoAr_()) {
    throw new Error(MSG_CEMADEN_FORA_DO_AR);
  }

  let resposta;
  const inicioFetch = Date.now();
  try {
    resposta = UrlFetchApp.fetch(url, opcoes);
  } catch (erroRede) {
    marcarCemadenForaDoAr_();
    throw new Error(MSG_CEMADEN_FORA_DO_AR + ' (' + erroRede.message + ')');
  }
  // resposta muito lenta = serviço instável: evita prender o painel nas próximas aberturas
  if (Date.now() - inicioFetch > SEGUNDOS_CEMADEN_LENTO * 1000) {
    marcarCemadenForaDoAr_();
  } else {
    limparCemadenForaDoAr_();
  }

  const codigoHttp = resposta.getResponseCode();
  const corpoTexto = resposta.getContentText('UTF-8') || '';

  if (codigoHttp < 200 || codigoHttp >= 300) {
    if (usarPed && (codigoHttp === 401 || codigoHttp === 403)) {
      throw new Error('Token da API PED do CEMADEN inválido ou expirado (HTTP ' + codigoHttp + ').');
    }
    throw new Error('O CEMADEN retornou erro HTTP ' + codigoHttp + ' na fonte ' + nomeFonte + '.');
  }

  if (!corpoTexto.trim()) {
    throw new Error('O CEMADEN retornou uma resposta vazia na fonte ' + nomeFonte + '.');
  }

  try {
    return {
      fonte: nomeFonte,
      payload: JSON.parse(corpoTexto)
    };
  } catch (erroJson) {
    throw new Error('Não foi possível interpretar o JSON retornado pelo CEMADEN (' + erroJson.message + ').');
  }
}

/**
 * Extrai o array de estações independentemente de o payload vir como array
 * direto ou encapsulado em propriedades comuns de APIs REST.
 */
function extrairListaRegistros_(payload) {
  if (Array.isArray(payload)) {
    return payload;
  }
  if (payload && typeof payload === 'object') {
    const chavesPossiveis = ['dados', 'data', 'items', 'estacoes', 'pcds', 'content', 'results'];
    for (let i = 0; i < chavesPossiveis.length; i++) {
      const lista = payload[chavesPossiveis[i]];
      if (Array.isArray(lista)) {
        return lista;
      }
    }
  }
  throw new Error('Formato inesperado na resposta JSON do CEMADEN.');
}

/**
 * Filtro geográfico estrito para São Carlos (SP):
 * 1) Prioriza código IBGE exato 3548906 (se o campo existir, precisa bater).
 * 2) Só aplica fallback por nome ("São Carlos" / "Sao Carlos") quando o código
 *    IBGE não estiver presente no objeto, exigindo UF === "SP" se informada.
 */
function ehEstacaoSaoCarlos_(item) {
  if (!item || typeof item !== 'object') {
    return false;
  }

  const rawIbge = item.codibge !== undefined ? item.codibge
    : (item.codIbge !== undefined ? item.codIbge
    : (item.id_ibge !== undefined ? item.id_ibge : item.ibge));

  if (rawIbge !== undefined && rawIbge !== null && String(rawIbge).trim() !== '') {
    return String(rawIbge).trim() === CONFIG.COD_IBGE_SAO_CARLOS;
  }

  const cidade = normalizarTextoComparacao_(item.cidade || item.municipio || item.nomeMunicipio || '');
  const uf = normalizarTextoComparacao_(item.uf || item.estado || '');

  if (uf && uf !== CONFIG.UF_ALVO) {
    return false;
  }

  return cidade === 'SAO CARLOS';
}

/**
 * Converte um item bruto do CEMADEN para o formato padronizado do projeto.
 */
function normalizarRegistroEstacao_(item, dataIso, timestampIso, fonteBase) {
  const idBruto = item.idestacao !== undefined ? item.idestacao
    : (item.idEstacao !== undefined ? item.idEstacao
    : (item.idpcd !== undefined ? item.idpcd : item.id));
  const idEstacao = idBruto !== undefined && idBruto !== null ? String(idBruto).trim() : '';

  const nomeBruto = item.nomeestacao || item.nomeEstacao || item.nome || ('Estação ' + (idEstacao || 'Desconhecida'));
  const nome = String(nomeBruto).trim();
  const nomeNormalizado = normalizarTextoComparacao_(nome);

  const municipioBruto = item.cidade || item.municipio || item.nomeMunicipio || CONFIG.MUNICIPIO_ALVO;
  const municipio = String(municipioBruto).trim() || CONFIG.MUNICIPIO_ALVO;
  const uf = String(item.uf || CONFIG.UF_ALVO).trim().toUpperCase();
  const codIbge = String(item.codibge || item.codIbge || CONFIG.COD_IBGE_SAO_CARLOS).trim();

  const chuva = converterNumeroChuva_(
    item.acc24hr !== undefined ? item.acc24hr
      : (item.acumulado24h !== undefined ? item.acumulado24h : item.chuva24h)
  );

  const coords = resolverCoordenadas_(item, idEstacao, nomeNormalizado);
  const dataHoraMedicao = String(
    item.datahoraUltimovalor || item.dataHoraUltimovalor || item.dataHora || item.datahora || ''
  ).trim();

  let fonteFinal = fonteBase;
  if (coords.origem === 'FALLBACK_ESTACAO' || coords.origem === 'FALLBACK_CENTRO') {
    fonteFinal += '+COORD_FALLBACK';
  }
  if (chuva.semRegistro) {
    fonteFinal += '+SEM_ACC24H';
  }

  return {
    dataColeta: dataIso,
    timestampColeta: timestampIso,
    id: idEstacao,
    nome: nome,
    municipio: municipio,
    uf: uf,
    codIbge: codIbge,
    latitude: coords.lat,
    longitude: coords.lon,
    acumulado24h: chuva.valor,
    dataHoraMedicao: dataHoraMedicao,
    fonte: fonteFinal
  };
}

/**
 * Resolve latitude e longitude da estação usando o JSON quando disponível,
 * ou fallback mapeado para São Carlos caso o endpoint público omita coordenadas.
 */
function resolverCoordenadas_(item, idEstacao, nomeNormalizado) {
  const latApi = converterCoordenada_(item.latitude !== undefined ? item.latitude : item.lat);
  const lonApi = converterCoordenada_(item.longitude !== undefined ? item.longitude : (item.lon !== undefined ? item.lon : item.lng));

  if (latApi !== null && lonApi !== null && latApi !== 0 && lonApi !== 0) {
    return { lat: latApi, lon: lonApi, origem: 'API' };
  }

  if (idEstacao && COORDENADAS_FALLBACK_SAO_CARLOS.porId[idEstacao]) {
    const porId = COORDENADAS_FALLBACK_SAO_CARLOS.porId[idEstacao];
    return { lat: porId.lat, lon: porId.lon, origem: 'FALLBACK_ESTACAO' };
  }

  if (nomeNormalizado && COORDENADAS_FALLBACK_SAO_CARLOS.porNome[nomeNormalizado]) {
    const porNome = COORDENADAS_FALLBACK_SAO_CARLOS.porNome[nomeNormalizado];
    return { lat: porNome.lat, lon: porNome.lon, origem: 'FALLBACK_ESTACAO' };
  }

  return { lat: CENTRO_SAO_CARLOS.lat, lon: CENTRO_SAO_CARLOS.lon, origem: 'FALLBACK_CENTRO' };
}

/**
 * Converte um registro padronizado para a linha correspondente no Google Sheets.
 */
function registroParaLinha_(reg) {
  return [
    reg.dataColeta,
    reg.timestampColeta,
    reg.id,
    reg.nome,
    reg.municipio,
    reg.uf,
    reg.codIbge,
    reg.latitude,
    reg.longitude,
    reg.acumulado24h,
    reg.dataHoraMedicao,
    reg.fonte
  ];
}

/**
 * Atualiza a aba Ultima_Coleta substituindo os registros anteriores.
 */
function atualizarUltimaColeta_(abaUltima, registros) {
  const ultimaLinha = abaUltima.getLastRow();
  if (ultimaLinha > 1) {
    abaUltima.getRange(2, 1, ultimaLinha - 1, CABECALHOS.length).clearContent();
  }

  if (registros.length === 0) {
    return;
  }

  const linhas = registros.map(registroParaLinha_);
  abaUltima.getRange(2, 1, linhas.length, CABECALHOS.length).setValues(linhas);
  aplicarFormatacaoDados_(abaUltima, linhas.length);
}

/**
 * Atualiza a aba Historico_Diario substituindo apenas os registros da data informada.
 */
function atualizarHistoricoDiario_(abaHistorico, dataIso, novosRegistros) {
  const datasSubstituir = {};
  datasSubstituir[dataIso] = true;
  mesclarRegistrosHistorico_(abaHistorico, datasSubstituir, novosRegistros);
}

/**
 * Mescla novos registros em Historico_Diario substituindo somente as datas
 * presentes em datasSubstituir (yyyy-MM-dd), evitando duplicidade e mantendo ordem.
 */
function mesclarRegistrosHistorico_(abaHistorico, datasSubstituir, novosRegistros) {
  const ultimaLinha = abaHistorico.getLastRow();
  let linhasMantidas = [];

  if (ultimaLinha > 1) {
    const valoresAtuais = abaHistorico.getRange(2, 1, ultimaLinha - 1, CABECALHOS.length).getValues();
    linhasMantidas = valoresAtuais
      .filter(function (linha) {
        const dataLinha = normalizarDataIso_(linha[0]);
        return dataLinha && !datasSubstituir[dataLinha];
      })
      .map(function (linha) {
        return [
          normalizarDataIso_(linha[0]),
          normalizarTextoDataHora_(linha[1]),
          String(linha[2] || '').trim(),
          String(linha[3] || '').trim(),
          String(linha[4] || CONFIG.MUNICIPIO_ALVO).trim(),
          String(linha[5] || CONFIG.UF_ALVO).trim(),
          String(linha[6] || CONFIG.COD_IBGE_SAO_CARLOS).trim(),
          Number(linha[7]) || CENTRO_SAO_CARLOS.lat,
          Number(linha[8]) || CENTRO_SAO_CARLOS.lon,
          converterNumeroChuva_(linha[9]).valor,
          normalizarTextoDataHora_(linha[10]),
          String(linha[11] || '').trim()
        ];
      });
  }

  const linhasNovas = novosRegistros.map(registroParaLinha_);
  const todasAsLinhas = linhasMantidas.concat(linhasNovas);

  // Ordena cronologicamente por data e, dentro do mesmo dia, por acumulado 24h desc
  todasAsLinhas.sort(function (a, b) {
    if (a[0] !== b[0]) {
      return a[0].localeCompare(b[0]);
    }
    return Number(b[9]) - Number(a[9]);
  });

  if (ultimaLinha > 1) {
    abaHistorico.getRange(2, 1, ultimaLinha - 1, CABECALHOS.length).clearContent();
  }

  if (todasAsLinhas.length > 0) {
    abaHistorico.getRange(2, 1, todasAsLinhas.length, CABECALHOS.length).setValues(todasAsLinhas);
    aplicarFormatacaoDados_(abaHistorico, todasAsLinhas.length);
  }
}

/**
 * Carga inicial idempotente de Novembro/2026 em Historico_Diario.
 * Só insere os registros se ainda não houver nenhum dado de '2026-11' na aba.
 */
function garantirHistoricoNovembro2026_(abaHistorico) {
  const ultimaLinha = abaHistorico.getLastRow();
  if (ultimaLinha > 1) {
    const datasExistentes = abaHistorico.getRange(2, 1, ultimaLinha - 1, 1).getValues();
    for (let i = 0; i < datasExistentes.length; i++) {
      if (normalizarDataIso_(datasExistentes[i][0]).indexOf('2026-11') === 0) {
        return false;
      }
    }
  }

  const timestampCarga = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, "yyyy-MM-dd'T'HH:mm:ssXXX");
  const coordCj = COORDENADAS_FALLBACK_SAO_CARLOS.porId['7274'];
  const coordJsp = COORDENADAS_FALLBACK_SAO_CARLOS.porId['7273'];
  const registrosNov = [];

  for (let i = 0; i < DADOS_NOVEMBRO_2026_ANEXO.length; i++) {
    const dia = DADOS_NOVEMBRO_2026_ANEXO[i];
    const partes = dia.data.split('-');
    const medicaoBr = partes[2] + '/' + partes[1] + '/' + partes[0].slice(2) + ' 23:50';

    registrosNov.push({
      dataColeta: dia.data,
      timestampColeta: timestampCarga,
      id: '7274',
      nome: 'Cidade Jardim',
      municipio: CONFIG.MUNICIPIO_ALVO,
      uf: CONFIG.UF_ALVO,
      codIbge: CONFIG.COD_IBGE_SAO_CARLOS,
      latitude: coordCj.lat,
      longitude: coordCj.lon,
      acumulado24h: Number(dia.cidadeJardim),
      dataHoraMedicao: medicaoBr,
      fonte: 'CEMADEN_CSV_IMPORTADO'
    });

    registrosNov.push({
      dataColeta: dia.data,
      timestampColeta: timestampCarga,
      id: '7273',
      nome: 'Jardim São Paulo',
      municipio: CONFIG.MUNICIPIO_ALVO,
      uf: CONFIG.UF_ALVO,
      codIbge: CONFIG.COD_IBGE_SAO_CARLOS,
      latitude: coordJsp.lat,
      longitude: coordJsp.lon,
      acumulado24h: Number(dia.jardimSaoPaulo),
      dataHoraMedicao: medicaoBr,
      fonte: 'CEMADEN_CSV_IMPORTADO'
    });
  }

  mesclarRegistrosHistorico_(abaHistorico, {}, registrosNov);
  SpreadsheetApp.flush();
  return true;
}

/* ============================================================================
 * ESTRUTURA DO GOOGLE SHEETS
 * ============================================================================ */

/**
 * Garante a existência e formatação das abas Historico_Diario e Ultima_Coleta.
 */
function garantirEstruturaPlanilha_() {
  const ss = obterPlanilhaAtiva_();
  const abaHistorico = criarOuConfigurarAba_(ss, CONFIG.ABA_HISTORICO);
  const abaUltima = criarOuConfigurarAba_(ss, CONFIG.ABA_ULTIMA_COLETA);

  return {
    planilha: ss,
    abaHistorico: abaHistorico,
    abaUltima: abaUltima
  };
}

/**
 * Obtém a planilha ativa com mensagem clara caso o script não esteja vinculado.
 */
function obterPlanilhaAtiva_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error(
      'Nenhuma planilha Google Sheets ativa foi encontrada. Crie este projeto a partir ' +
      'de uma planilha (Extensões > Apps Script).'
    );
  }
  return ss;
}

/**
 * Cria a aba se não existir, define cabeçalhos e congela a primeira linha.
 */
function criarOuConfigurarAba_(ss, nomeAba) {
  let aba = ss.getSheetByName(nomeAba);
  if (!aba) {
    aba = ss.insertSheet(nomeAba);
  }

  const intervaloCabecalho = aba.getRange(1, 1, 1, CABECALHOS.length);
  const cabecalhoAtual = intervaloCabecalho.getValues()[0];
  const precisaCabecalho = cabecalhoAtual.some(function (valor, idx) {
    return String(valor).trim() !== CABECALHOS[idx];
  });

  if (precisaCabecalho) {
    intervaloCabecalho.setValues([CABECALHOS]);
  }

  intervaloCabecalho
    .setFontWeight('bold')
    .setBackground('#0f172a')
    .setFontColor('#f8fafc');

  if (aba.getFrozenRows() !== 1) {
    aba.setFrozenRows(1);
  }

  return aba;
}

/**
 * Aplica formatação de texto nas colunas de data/ID e numérica nas medidas.
 */
function aplicarFormatacaoDados_(aba, totalLinhas) {
  if (totalLinhas <= 0) {
    return;
  }
  aba.getRange(2, 1, totalLinhas, 3).setNumberFormat('@');         // Data_Coleta, Timestamp, ID
  aba.getRange(2, 7, totalLinhas, 1).setNumberFormat('@');         // Cod_IBGE
  aba.getRange(2, 8, totalLinhas, 2).setNumberFormat('0.0000');    // Latitude, Longitude
  aba.getRange(2, 10, totalLinhas, 1).setNumberFormat('0.0');      // Acumulado_24h_mm
  aba.getRange(2, 11, totalLinhas, 1).setNumberFormat('@');        // Data_Hora_Medicao
}

/* ============================================================================
 * API INTERNA PARA O FRONTEND (google.script.run)
 * ============================================================================ */

/**
 * Dispara coleta imediata no CEMADEN e retorna o payload atualizado do painel.
 *
 * @param {number} diasHistorico Quantidade de dias na série histórica (7, 15, 30).
 * @param {string} filtroPeriodo 'ULTIMOS_30' (padrão) ou mês no formato 'yyyy-MM'.
 * @return {Object} Dados completos do dashboard.
 */
function atualizarDadosAgora(diasHistorico, filtroPeriodo) {
  coletarDadosCemaden();
  return obterDadosDashboard(diasHistorico, filtroPeriodo);
}

/**
 * Retorna os indicadores, estações da última coleta, série histórica diária
 * filtrada pelos últimos N dias e série detalhada por estação (30 dias ou mês).
 *
 * @param {number} diasHistorico Quantidade de dias (padrão 30).
 * @param {string} filtroPeriodo 'ULTIMOS_30' (padrão) ou mês no formato 'yyyy-MM'.
 * @return {Object} Payload do dashboard.
 */
function obterDadosDashboard(diasHistorico, filtroPeriodo) {
  const diasSolicitados = Number(diasHistorico);
  const dias = [7, 15, 30].indexOf(diasSolicitados) !== -1
    ? diasSolicitados
    : CONFIG.DIAS_PADRAO_DASHBOARD;

  const estrutura = garantirEstruturaPlanilha_();
  garantirHistoricoNovembro2026_(estrutura.abaHistorico);

  const agora = new Date();
  let estacoes = lerRegistrosAba_(estrutura.abaUltima);
  let historicoCompleto = lerRegistrosAba_(estrutura.abaHistorico);

  // Na primeira abertura ou quando a última coleta estiver defasada (> 15 min / dia anterior),
  // dispara coleta automática em tempo real no CEMADEN
  if ((estacoes.length === 0 || coletaEstaDesatualizada_(estacoes, agora)) && !(estacoes.length > 0 && cemadenForaDoAr_())) {
    try {
      coletarDadosCemaden();
      estacoes = lerRegistrosAba_(estrutura.abaUltima);
      historicoCompleto = lerRegistrosAba_(estrutura.abaHistorico);
    } catch (erroAutoColeta) {
      Logger.log('Aviso na coleta automática do dashboard: ' + erroAutoColeta.message);
      if (estacoes.length === 0) {
        throw erroAutoColeta;
      }
    }
  }

  const mapaInativas = construirMapaInativas_(estacoes, agora);

  // Ordena estações: ativas primeiro, depois maior acumulado 24h e nome
  estacoes.sort(function (a, b) {
    if (Boolean(a.inativa) !== Boolean(b.inativa)) {
      return a.inativa ? 1 : -1;
    }
    if (b.acumulado24h !== a.acumulado24h) {
      return b.acumulado24h - a.acumulado24h;
    }
    return a.nome.localeCompare(b.nome, 'pt-BR');
  });

  const estacoesAtivasLista = estacoes.filter(function (e) { return !e.inativa; });

  if (precisaSincronizarHistoricoHorario_(historicoCompleto, agora)) {
    const lockSync = LockService.getScriptLock();
    let bloqueioSync = false;
    try {
      bloqueioSync = lockSync.tryLock(15000);
      if (bloqueioSync) {
        const alvosSync = estacoesAtivasLista.filter(function (e) { return Boolean(e.id); });
        const resHorarios = buscarSeriesHorariasCemaden_(alvosSync);
        if (resHorarios.totalSucesso > 0) {
          const resSync = sincronizarHistoricoPorHorario_(
            estrutura.abaHistorico,
            estacoes,
            resHorarios.porDiaHoraEstacao,
            agora
          );
          if (resSync.sincronizado) {
            SpreadsheetApp.flush();
            historicoCompleto = lerRegistrosAba_(estrutura.abaHistorico);
          }
        }
      }
    } catch (erroSyncDashboard) {
      Logger.log('Aviso na sincronização automática do histórico: ' + erroSyncDashboard.message);
    } finally {
      if (bloqueioSync) {
        lockSync.releaseLock();
      }
    }
  }

  // Cálculo dos KPIs considerando apenas estações ativas (com fallback se todas inativas)
  const baseCalculo = estacoesAtivasLista.length > 0 ? estacoesAtivasLista : estacoes;

  let soma24h = 0;
  let maxima24h = 0;
  let estacaoMaxima = baseCalculo.length > 0 ? baseCalculo[0].nome : '—';

  for (let i = 0; i < baseCalculo.length; i++) {
    const est = baseCalculo[i];
    soma24h += est.acumulado24h;
    if (i === 0 || est.acumulado24h > maxima24h) {
      maxima24h = est.acumulado24h;
      estacaoMaxima = est.nome;
    }
  }

  let ultimaAtualizacao = '';
  let fonte = '';
  for (let i = 0; i < estacoes.length; i++) {
    if (!ultimaAtualizacao && estacoes[i].timestampColeta) {
      ultimaAtualizacao = estacoes[i].timestampColeta;
    }
    if (!fonte && estacoes[i].fonte) {
      fonte = estacoes[i].fonte;
    }
  }

  const media24h = baseCalculo.length > 0
    ? Number((soma24h / baseCalculo.length).toFixed(2))
    : 0;

  // Agrupamento do histórico por data (yyyy-MM-dd)
  const mapaPorDia = {};
  for (let i = 0; i < historicoCompleto.length; i++) {
    const reg = historicoCompleto[i];
    if (!reg.dataColeta) {
      continue;
    }
    const nomeEstCanon = normalizarNomeEstacaoCanonico_(reg.nome);
    if (mapaInativas[nomeEstCanon] && Number(reg.acumulado24h) === 0) {
      continue;
    }
    if (!mapaPorDia[reg.dataColeta]) {
      mapaPorDia[reg.dataColeta] = {
        soma: 0,
        quantidade: 0,
        maxima: 0
      };
    }
    const grupo = mapaPorDia[reg.dataColeta];
    grupo.soma += reg.acumulado24h;
    grupo.quantidade += 1;
    if (reg.acumulado24h > grupo.maxima) {
      grupo.maxima = reg.acumulado24h;
    }
  }

  const datasOrdenadas = Object.keys(mapaPorDia).sort();
  const corteInicio = datasOrdenadas.length > dias ? datasOrdenadas.length - dias : 0;
  const datasFiltradas = datasOrdenadas.slice(corteInicio);

  const serieHistorica = datasFiltradas.map(function (dataIso) {
    const g = mapaPorDia[dataIso];
    const mediaDia = g.quantidade > 0 ? Number((g.soma / g.quantidade).toFixed(2)) : 0;
    return {
      data: dataIso,
      media: mediaDia,
      maxima: Number(g.maxima.toFixed(2)),
      estacoesCount: g.quantidade
    };
  });

  const dadosMensais = montarDadosMensais_(historicoCompleto, filtroPeriodo, mapaInativas);

  return {
    sucesso: true,
    cemadenForaDoAr: cemadenForaDoAr_(),
    diasHistorico: dias,
    ultimaAtualizacao: ultimaAtualizacao,
    fonte: fonte || (PED_TOKEN.trim() ? 'CEMADEN_PED_API' : 'CEMADEN_PUBLICO_SP'),
    kpis: {
      media24h: media24h,
      maxima24h: Number(maxima24h.toFixed(2)),
      estacaoMaxima: estacaoMaxima,
      totalEstacoes: estacoes.length,
      estacoesAtivas: estacoesAtivasLista.length,
      estacoesInativas: estacoes.length - estacoesAtivasLista.length
    },
    estacoes: estacoes,
    serieHistorica: serieHistorica,
    dadosMensais: dadosMensais
  };
}

/**
 * Retorna a série por estação para os últimos 30 dias ('ULTIMOS_30')
 * ou para um mês específico ('yyyy-MM').
 *
 * @param {string} filtroPeriodo 'ULTIMOS_30' ou mês 'yyyy-MM'.
 * @return {Object} Dados consolidados do período.
 */
function obterSerieMensal(filtroPeriodo) {
  const estrutura = garantirEstruturaPlanilha_();
  garantirHistoricoNovembro2026_(estrutura.abaHistorico);
  const estacoesUltima = lerRegistrosAba_(estrutura.abaUltima);
  const mapaInativas = construirMapaInativas_(estacoesUltima, new Date());
  const historicoCompleto = lerRegistrosAba_(estrutura.abaHistorico);
  return {
    sucesso: true,
    dadosMensais: montarDadosMensais_(historicoCompleto, filtroPeriodo, mapaInativas)
  };
}

/**
 * Importa um CSV oficial do CEMADEN (leituras subdiárias 00:00–23:59) ou um
 * CSV diário resumido para atualizar Historico_Diario sem duplicidades.
 *
 * @param {string} conteudoCsv Conteúdo textual do arquivo CSV enviado.
 * @return {Object} Resumo da importação e dados mensais atualizados.
 */
function importarHistoricoCsvCemaden(conteudoCsv) {
  const textoLimpo = String(conteudoCsv || '').replace(/^\uFEFF/, '');
  if (!textoLimpo.trim()) {
    throw new Error('O arquivo CSV enviado está vazio.');
  }

  const linhasBrutas = textoLimpo.split(/\r?\n/).filter(function (l) {
    return l.trim().length > 0;
  });

  const cabecalhoBrutoIdx = encontrarLinhaCabecalhoBruto_(linhasBrutas);
  const cabecalhoResumoIdx = cabecalhoBrutoIdx === -1 ? encontrarLinhaCabecalhoResumo_(linhasBrutas) : -1;

  if (cabecalhoBrutoIdx === -1 && cabecalhoResumoIdx === -1) {
    throw new Error(
      'Cabeçalho CSV não reconhecido. Envie o CSV padrão do CEMADEN ' +
      '(municipio, codEstacao, nomeEstacao, datahora, valorMedida) ou resumo diário.'
    );
  }

  const parsed = cabecalhoBrutoIdx !== -1
    ? agregarCsvBrutoCemaden_(linhasBrutas, cabecalhoBrutoIdx)
    : agregarCsvResumoDiario_(linhasBrutas, cabecalhoResumoIdx);

  if (parsed.registros.length === 0) {
    throw new Error('Nenhum registro válido de São Carlos (SP) foi encontrado no CSV enviado.');
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    throw new Error('Outra atualização está em andamento. Tente importar novamente em alguns segundos.');
  }

  try {
    const estrutura = garantirEstruturaPlanilha_();
    garantirHistoricoNovembro2026_(estrutura.abaHistorico);
    mesclarRegistrosHistorico_(estrutura.abaHistorico, parsed.datasSubstituir, parsed.registros);
    SpreadsheetApp.flush();

    const estacoesUltima = lerRegistrosAba_(estrutura.abaUltima);
    const mapaInativas = construirMapaInativas_(estacoesUltima, new Date());
    const historicoAtualizado = lerRegistrosAba_(estrutura.abaHistorico);
    const dadosMensais = montarDadosMensais_(historicoAtualizado, parsed.mesPrincipal, mapaInativas);

    return {
      sucesso: true,
      totalDiasImportados: Object.keys(parsed.datasSubstituir).length,
      totalRegistros: parsed.registros.length,
      mesPrincipal: parsed.mesPrincipal,
      dadosMensais: dadosMensais
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Gera o histórico completo da aba Historico_Diario em formato CSV separado
 * por ponto e vírgula (;) com BOM UTF-8 (\uFEFF) para Excel em português.
 *
 * @return {Object} Conteúdo e metadados do arquivo CSV.
 */
function exportarHistoricoCSV() {
  const estrutura = garantirEstruturaPlanilha_();
  const registros = lerRegistrosAba_(estrutura.abaHistorico);

  if (registros.length === 0) {
    throw new Error('Ainda não há registros no histórico para exportar. Clique em "Atualizar Agora" primeiro.');
  }

  const linhasCsv = [CABECALHOS.map(escaparCampoCSV_).join(';')];

  for (let i = 0; i < registros.length; i++) {
    const r = registros[i];
    const campos = [
      r.dataColeta,
      r.timestampColeta,
      r.id,
      r.nome,
      r.municipio,
      r.uf,
      r.codIbge,
      String(r.latitude).replace('.', ','),
      String(r.longitude).replace('.', ','),
      r.acumulado24h.toFixed(1).replace('.', ','),
      r.dataHoraMedicao,
      r.fonte
    ];
    linhasCsv.push(campos.map(escaparCampoCSV_).join(';'));
  }

  const dataHoje = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd');

  return {
    sucesso: true,
    nomeArquivo: 'pluviometria_cemaden_sao_carlos_' + dataHoje + '.csv',
    mimeType: 'text/csv;charset=utf-8;',
    conteudo: '\uFEFF' + linhasCsv.join('\r\n')
  };
}

/**
 * Gera um GeoJSON FeatureCollection válido em EPSG:4326 ([longitude, latitude])
 * com as estações da última coleta pronto para abrir no QGIS.
 *
 * @return {Object} Conteúdo e metadados do arquivo GeoJSON.
 */
function exportarEstacoesGeoJSON() {
  const estrutura = garantirEstruturaPlanilha_();
  const estacoes = lerRegistrosAba_(estrutura.abaUltima);

  if (estacoes.length === 0) {
    throw new Error('Nenhuma estação coletada ainda para exportar GeoJSON. Clique em "Atualizar Agora" primeiro.');
  }

  const features = estacoes.map(function (est) {
    return {
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [Number(est.longitude), Number(est.latitude)]
      },
      properties: {
        id: est.id,
        nome: est.nome,
        municipio: est.municipio,
        uf: est.uf,
        ibge: est.codIbge,
        acumulado_24h_mm: Number(est.acumulado24h),
        data_medicao: est.dataHoraMedicao,
        data_coleta: est.dataColeta,
        timestamp_coleta: est.timestampColeta,
        url_grafico: CONFIG.URL_GRAFICO_BASE + encodeURIComponent(est.id)
      }
    };
  });

  const featureCollection = {
    type: 'FeatureCollection',
    name: 'cemaden_estacoes_sao_carlos',
    crs: {
      type: 'name',
      properties: {
        name: 'urn:ogc:def:crs:OGC:1.3:CRS84'
      }
    },
    features: features
  };

  const dataHoje = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd');

  return {
    sucesso: true,
    nomeArquivo: 'cemaden_estacoes_sao_carlos_' + dataHoje + '.geojson',
    mimeType: 'application/geo+json;charset=utf-8;',
    conteudo: JSON.stringify(featureCollection, null, 2)
  };
}

/* ============================================================================
 * FUNÇÕES AUXILIARES DE LEITURA E NORMALIZAÇÃO
 * ============================================================================ */

/**
 * Lê todas as linhas de dados de uma aba e devolve objetos com tipos primitivos.
 */
function lerRegistrosAba_(aba) {
  const ultimaLinha = aba.getLastRow();
  if (ultimaLinha <= 1) {
    return [];
  }

  const valores = aba.getRange(2, 1, ultimaLinha - 1, CABECALHOS.length).getValues();
  const registros = [];

  for (let i = 0; i < valores.length; i++) {
    const linha = valores[i];
    const dataColeta = normalizarDataIso_(linha[0]);
    const id = String(linha[2] || '').trim();
    const nome = String(linha[3] || '').trim();

    if (!dataColeta && !id && !nome) {
      continue;
    }

    const lat = converterCoordenada_(linha[7]);
    const lon = converterCoordenada_(linha[8]);

    registros.push({
      dataColeta: dataColeta,
      timestampColeta: normalizarTextoDataHora_(linha[1]),
      id: id,
      nome: nome,
      municipio: String(linha[4] || CONFIG.MUNICIPIO_ALVO).trim(),
      uf: String(linha[5] || CONFIG.UF_ALVO).trim(),
      codIbge: String(linha[6] || CONFIG.COD_IBGE_SAO_CARLOS).trim(),
      latitude: lat !== null ? lat : CENTRO_SAO_CARLOS.lat,
      longitude: lon !== null ? lon : CENTRO_SAO_CARLOS.lon,
      acumulado24h: converterNumeroChuva_(linha[9]).valor,
      dataHoraMedicao: normalizarTextoDataHora_(linha[10]),
      fonte: String(linha[11] || '').trim(),
      urlGrafico: id ? (CONFIG.URL_GRAFICO_BASE + encodeURIComponent(id)) : ''
    });
  }

  return registros;
}

/**
 * Normaliza células de data do Google Sheets (Date ou string) para 'yyyy-MM-dd'.
 */
function normalizarDataIso_(valor) {
  if (valor instanceof Date && !isNaN(valor.getTime())) {
    return Utilities.formatDate(valor, CONFIG.TIMEZONE, 'yyyy-MM-dd');
  }
  const texto = String(valor || '').trim();
  if (!texto) {
    return '';
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(texto)) {
    return texto.slice(0, 10);
  }
  const matchBr = texto.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (matchBr) {
    return matchBr[3] + '-' + matchBr[2] + '-' + matchBr[1];
  }
  return texto;
}

/**
 * Garante que valores de data/hora lidos da planilha virem strings puras.
 */
function normalizarTextoDataHora_(valor) {
  if (valor instanceof Date && !isNaN(valor.getTime())) {
    return Utilities.formatDate(valor, CONFIG.TIMEZONE, 'dd/MM/yyyy HH:mm:ss');
  }
  return String(valor || '').trim();
}

/**
 * Remove acentos e converte para maiúsculas para comparação segura de texto.
 */
function normalizarTextoComparacao_(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();
}

/**
 * Converte leitura pluviométrica (ex.: 24.6, "24,6", "-", null) para número >= 0.
 */
function converterNumeroChuva_(valor) {
  if (valor === null || valor === undefined) {
    return { valor: 0, semRegistro: true };
  }
  if (typeof valor === 'number') {
    if (!isFinite(valor) || valor < 0) {
      return { valor: 0, semRegistro: true };
    }
    return { valor: Number(valor.toFixed(2)), semRegistro: false };
  }

  const texto = String(valor).trim();
  if (!texto || texto === '-' || texto.toLowerCase() === 'null' || texto.toLowerCase() === 'na') {
    return { valor: 0, semRegistro: true };
  }

  const numero = Number(texto.replace(',', '.'));
  if (!isFinite(numero) || numero < 0) {
    return { valor: 0, semRegistro: true };
  }
  return { valor: Number(numero.toFixed(2)), semRegistro: false };
}

/**
 * Converte coordenada geográfica numérica com segurança.
 */
function converterCoordenada_(valor) {
  if (valor === null || valor === undefined || valor === '') {
    return null;
  }
  const numero = typeof valor === 'number'
    ? valor
    : Number(String(valor).trim().replace(',', '.'));
  return isFinite(numero) ? numero : null;
}

/**
 * Escapa valores de células CSV segundo padrão RFC 4180 para separador ';'.
 */
function escaparCampoCSV_(valor) {
  const texto = valor === null || valor === undefined ? '' : String(valor);
  if (/[;"\r\n]/.test(texto)) {
    return '"' + texto.replace(/"/g, '""') + '"';
  }
  return texto;
}

/* ============================================================================
 * SÉRIE MENSAL POR ESTAÇÃO E IMPORTADOR DE CSV DO CEMADEN
 * ============================================================================ */

/**
 * Consolida os registros de Historico_Diario nos últimos 30 dias corridos ('ULTIMOS_30')
 * ou por mês específico ('yyyy-MM'), gerando eixo diário contínuo, totais por estação
 * e média diária considerando as estações ativas presentes em cada data.
 */
function montarDadosMensais_(historicoCompleto, filtroPeriodo, mapaInativas) {
  const porMes = {};
  const porDiaEstacaoGeral = {};
  let maiorDataRegistrada = '';

  for (let i = 0; i < historicoCompleto.length; i++) {
    const reg = historicoCompleto[i];
    if (!reg.dataColeta || !/^\d{4}-\d{2}-\d{2}$/.test(reg.dataColeta)) {
      continue;
    }
    const mesIso = reg.dataColeta.slice(0, 7);
    const nomeEst = normalizarNomeEstacaoCanonico_(reg.nome);
    if (!nomeEst) {
      continue;
    }

    if (reg.dataColeta > maiorDataRegistrada) {
      maiorDataRegistrada = reg.dataColeta;
    }

    if (!porDiaEstacaoGeral[reg.dataColeta]) {
      porDiaEstacaoGeral[reg.dataColeta] = {};
    }
    porDiaEstacaoGeral[reg.dataColeta][nomeEst] = Number(reg.acumulado24h) || 0;

    if (!porMes[mesIso]) {
      porMes[mesIso] = {
        diasComDado: {},
        estacoes: {}
      };
    }

    porMes[mesIso].diasComDado[reg.dataColeta] = true;
    porMes[mesIso].estacoes[nomeEst] = true;
  }

  const chavesMes = Object.keys(porMes).sort().reverse();
  const mesesDisponiveis = chavesMes.map(function (m) {
    return {
      valor: m,
      rotulo: formatarRotuloMes_(m),
      totalDias: Object.keys(porMes[m].diasComDado).length
    };
  });

  if (mesesDisponiveis.length === 0) {
    return {
      modo: 'ULTIMOS_30',
      mesSelecionado: '',
      rotuloMes: '',
      rotuloPeriodo: 'Últimos 30 dias',
      mesesDisponiveis: [],
      datas: [],
      labels: [],
      seriesEstacoes: [],
      mediaDiaria: [],
      totalMediaMes: 0
    };
  }

  const filtroLimpo = String(filtroPeriodo || '').trim();
  const modoMesEspecifico = /^\d{4}-\d{2}$/.test(filtroLimpo) && Boolean(porMes[filtroLimpo]);
  const modo = modoMesEspecifico ? 'MES' : 'ULTIMOS_30';

  const datas = [];
  const labels = [];
  const estacoesMapa = {};
  let mesAtivo = '';
  let rotuloPeriodo = '';

  if (modo === 'MES') {
    mesAtivo = filtroLimpo;
    const infoMes = porMes[mesAtivo];
    const partesMes = mesAtivo.split('-');
    const ano = Number(partesMes[0]);
    const mesNum = Number(partesMes[1]);
    const mesAtualIso = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM');

    let ultimoDia = new Date(ano, mesNum, 0).getDate();
    if (mesAtivo >= mesAtualIso) {
      const diasPresentes = Object.keys(infoMes.diasComDado).sort();
      const ultimoDiaDado = diasPresentes.length > 0
        ? Number(diasPresentes[diasPresentes.length - 1].slice(8, 10))
        : 1;
      ultimoDia = Math.max(1, ultimoDiaDado);
    }

    const mesStr = String(mesNum).padStart(2, '0');
    for (let d = 1; d <= ultimoDia; d++) {
      const diaStr = String(d).padStart(2, '0');
      datas.push(mesAtivo + '-' + diaStr);
      labels.push(diaStr + '/' + mesStr);
    }

    Object.keys(infoMes.estacoes).forEach(function (nomeEst) {
      estacoesMapa[nomeEst] = true;
    });
    rotuloPeriodo = formatarRotuloMes_(mesAtivo);
  } else {
    const hojeIso = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd');
    const dataFimIso = maiorDataRegistrada > hojeIso ? maiorDataRegistrada : hojeIso;
    const partesFim = dataFimIso.split('-').map(Number);

    for (let i = 29; i >= 0; i--) {
      const dt = new Date(Date.UTC(partesFim[0], partesFim[1] - 1, partesFim[2] - i));
      const yyyy = dt.getUTCFullYear();
      const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(dt.getUTCDate()).padStart(2, '0');
      const dataIso = yyyy + '-' + mm + '-' + dd;

      datas.push(dataIso);
      labels.push(dd + '/' + mm);

      const mapaDia = porDiaEstacaoGeral[dataIso] || {};
      Object.keys(mapaDia).forEach(function (nomeEst) {
        estacoesMapa[nomeEst] = true;
      });
    }

    rotuloPeriodo = 'Últimos 30 dias (' + labels[0] + ' a ' + labels[labels.length - 1] + '/' + datas[datas.length - 1].slice(0, 4) + ')';
  }

  const estacoesNoPeriodo = Object.keys(estacoesMapa).sort(function (a, b) {
    return a.localeCompare(b, 'pt-BR');
  });

  const seriesEstacoes = estacoesNoPeriodo.map(function (nomeEst) {
    let somaPeriodo = 0;
    const presentes = [];
    const valores = datas.map(function (dataIso) {
      const mapaDia = porDiaEstacaoGeral[dataIso] || {};
      const temRegistro = mapaDia[nomeEst] !== undefined;
      presentes.push(temRegistro);
      const val = temRegistro ? Number(mapaDia[nomeEst]) : 0;
      somaPeriodo += val;
      return Number(val.toFixed(2));
    });

    return {
      nome: nomeEst,
      totalMes: Number(somaPeriodo.toFixed(2)),
      valores: valores,
      presentes: presentes,
      inativa: Boolean(mapaInativas && mapaInativas[nomeEst] && somaPeriodo === 0)
    };
  });

  const estacoesAtivasMedia = seriesEstacoes.filter(function (s) { return !s.inativa; });
  const listaBaseMedia = estacoesAtivasMedia.length > 0 ? estacoesAtivasMedia : seriesEstacoes;

  let somaMediaPeriodo = 0;
  const mediaDiaria = datas.map(function (_dataIso, idx) {
    let somaDia = 0;
    let qtdDia = 0;

    for (let j = 0; j < listaBaseMedia.length; j++) {
      const s = listaBaseMedia[j];
      if (s.presentes[idx]) {
        somaDia += Number(s.valores[idx]) || 0;
        qtdDia++;
      }
    }

    const mediaDia = qtdDia > 0
      ? Number((somaDia / qtdDia).toFixed(2))
      : 0;
    somaMediaPeriodo += mediaDia;
    return mediaDia;
  });

  return {
    modo: modo,
    mesSelecionado: mesAtivo,
    rotuloMes: rotuloPeriodo,
    rotuloPeriodo: rotuloPeriodo,
    mesesDisponiveis: mesesDisponiveis,
    datas: datas,
    labels: labels,
    seriesEstacoes: seriesEstacoes,
    mediaDiaria: mediaDiaria,
    totalMediaMes: Number(somaMediaPeriodo.toFixed(2))
  };
}

/**
 * Marca `inativa` em cada estação da última coleta e devolve mapa por nome canônico.
 */
function construirMapaInativas_(estacoes, agoraDate) {
  const mapa = {};
  const lista = Array.isArray(estacoes) ? estacoes : [];
  for (let i = 0; i < lista.length; i++) {
    const est = lista[i];
    const inativa = estacaoEstaInativa_(est.dataHoraMedicao, agoraDate);
    est.inativa = inativa;
    const nomeCanonico = normalizarNomeEstacaoCanonico_(est.nome);
    if (nomeCanonico) {
      mapa[nomeCanonico] = inativa;
    }
  }
  return mapa;
}

/**
 * Retorna true se a última medição registrada no CEMADEN estiver há mais de 48h
 * (ou vazia), indicando estação sem transmissão recente.
 */
function estacaoEstaInativa_(dataHoraMedicao, agoraDate) {
  const texto = String(dataHoraMedicao || '').trim();
  if (!texto) {
    return true;
  }

  let medicaoUtcMs = null;
  // Formatos do CEMADEN / Sheets: "04/12/26 10:50", "04/12/2026 10:50:00"
  const matchBr = texto.match(/^(\d{2})\/(\d{2})\/(\d{2,4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (matchBr) {
    const dia = Number(matchBr[1]);
    const mes = Number(matchBr[2]);
    const anoBruto = Number(matchBr[3]);
    const ano = matchBr[3].length === 2 ? 2000 + anoBruto : anoBruto;
    const hora = matchBr[4] !== undefined ? Number(matchBr[4]) : 12;
    const min = matchBr[5] !== undefined ? Number(matchBr[5]) : 0;
    const seg = matchBr[6] !== undefined ? Number(matchBr[6]) : 0;
    medicaoUtcMs = Date.UTC(ano, mes - 1, dia, hora, min, seg);
  } else {
    const matchIso = texto.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (matchIso) {
      medicaoUtcMs = Date.UTC(
        Number(matchIso[1]),
        Number(matchIso[2]) - 1,
        Number(matchIso[3]),
        matchIso[4] !== undefined ? Number(matchIso[4]) : 12,
        matchIso[5] !== undefined ? Number(matchIso[5]) : 0,
        matchIso[6] !== undefined ? Number(matchIso[6]) : 0
      );
    }
  }

  if (medicaoUtcMs === null || !isFinite(medicaoUtcMs)) {
    return false;
  }

  const agoraSpTexto = Utilities.formatDate(agoraDate || new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
  const p = agoraSpTexto.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/);
  const agoraUtcMs = p
    ? Date.UTC(Number(p[1]), Number(p[2]) - 1, Number(p[3]), Number(p[4]), Number(p[5]), Number(p[6]))
    : Date.now();

  const LIMITE_48H_MS = 48 * 60 * 60 * 1000;
  return (agoraUtcMs - medicaoUtcMs) > LIMITE_48H_MS;
}

/**
 * Retorna true se Ultima_Coleta estiver vazia, pertencer a um dia anterior
 * ou tiver mais minutos do que CONFIG.IDADE_MAXIMA_COLETA_MINUTOS.
 */
function coletaEstaDesatualizada_(estacoes, agoraDate) {
  if (!Array.isArray(estacoes) || estacoes.length === 0) {
    return true;
  }

  const agora = agoraDate || new Date();
  const hojeIso = Utilities.formatDate(agora, CONFIG.TIMEZONE, 'yyyy-MM-dd');

  let refEst = null;
  for (let i = 0; i < estacoes.length; i++) {
    if (estacoes[i] && (estacoes[i].timestampColeta || estacoes[i].dataColeta)) {
      refEst = estacoes[i];
      break;
    }
  }

  if (!refEst || refEst.dataColeta !== hojeIso) {
    return true;
  }

  const ts = String(refEst.timestampColeta || '').trim();
  if (!ts) {
    return true;
  }

  const coletaMs = Date.parse(ts);
  if (!isFinite(coletaMs)) {
    return true;
  }

  const limiteMs = CONFIG.IDADE_MAXIMA_COLETA_MINUTOS * 60 * 1000;
  return (agora.getTime() - coletaMs) > limiteMs;
}

/**
 * Converte '2026-11' para 'Novembro/2026'.
 */
function formatarRotuloMes_(mesIso) {
  const nomesMeses = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];
  const partes = String(mesIso || '').split('-');
  if (partes.length !== 2) {
    return mesIso;
  }
  const idx = Number(partes[1]) - 1;
  const nome = nomesMeses[idx] || partes[1];
  return nome + '/' + partes[0];
}

/**
 * Localiza o índice do cabeçalho do CSV bruto do CEMADEN.
 */
function encontrarLinhaCabecalhoBruto_(linhas) {
  for (let i = 0; i < Math.min(linhas.length, 15); i++) {
    const norm = normalizarTextoComparacao_(linhas[i]);
    if (norm.indexOf('NOMEESTACAO') !== -1 && norm.indexOf('VALORMEDIDA') !== -1) {
      return i;
    }
  }
  return -1;
}

/**
 * Localiza o índice do cabeçalho do CSV diário resumido (ex.: Data,Cidade Jardim (mm),...).
 */
function encontrarLinhaCabecalhoResumo_(linhas) {
  for (let i = 0; i < Math.min(linhas.length, 15); i++) {
    const norm = normalizarTextoComparacao_(linhas[i]);
    if (norm.indexOf('DATA') === 0 || norm.indexOf('"DATA"') === 0) {
      return i;
    }
  }
  return -1;
}

/**
 * Agrega leituras subdiárias (00:00–23:59) do CSV bruto do CEMADEN por dia e estação.
 */
function agregarCsvBrutoCemaden_(linhas, idxCabecalho) {
  const sep = detectarDelimitadorCsv_(linhas[idxCabecalho]);
  const cols = dividirLinhaCsv_(linhas[idxCabecalho], sep).map(normalizarTextoComparacao_);

  const idxMun = cols.indexOf('MUNICIPIO');
  const idxUf = cols.indexOf('UF');
  const idxCod = cols.indexOf('CODESTACAO');
  const idxNome = cols.indexOf('NOMEESTACAO');
  const idxLat = cols.indexOf('LATITUDE');
  const idxLon = cols.indexOf('LONGITUDE');
  const idxDataHora = cols.indexOf('DATAHORA');
  const idxValor = cols.indexOf('VALORMEDIDA');
  const idxData = cols.indexOf('DATA');

  const acumulado = {};
  const mesesContagem = {};

  for (let i = idxCabecalho + 1; i < linhas.length; i++) {
    const celulas = dividirLinhaCsv_(linhas[i], sep);
    if (celulas.length <= idxValor) {
      continue;
    }

    const mun = idxMun !== -1 ? normalizarTextoComparacao_(celulas[idxMun]) : '';
    const uf = idxUf !== -1 ? normalizarTextoComparacao_(celulas[idxUf]) : '';
    const codEst = idxCod !== -1 ? String(celulas[idxCod] || '').trim() : '';

    if (mun && mun !== 'SAO CARLOS') {
      continue;
    }
    if (uf && uf !== 'SP') {
      continue;
    }

    const dataBruta = idxData !== -1 && celulas[idxData]
      ? celulas[idxData]
      : (idxDataHora !== -1 ? celulas[idxDataHora] : '');
    const dataIso = normalizarDataIso_(dataBruta);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dataIso)) {
      continue;
    }

    const nomeEst = normalizarNomeEstacaoCanonico_(idxNome !== -1 ? celulas[idxNome] : '');
    if (!nomeEst) {
      continue;
    }

    const chave = dataIso + '||' + nomeEst;
    if (!acumulado[chave]) {
      const idMapeado = resolverIdPorCodigoCemaden_(codEst, nomeEst);
      const lat = idxLat !== -1 ? converterCoordenada_(celulas[idxLat]) : null;
      const lon = idxLon !== -1 ? converterCoordenada_(celulas[idxLon]) : null;
      const coordFallback = COORDENADAS_FALLBACK_SAO_CARLOS.porNome[normalizarTextoComparacao_(nomeEst)] || CENTRO_SAO_CARLOS;

      acumulado[chave] = {
        dataIso: dataIso,
        id: idMapeado,
        nome: nomeEst,
        latitude: lat !== null ? lat : coordFallback.lat,
        longitude: lon !== null ? lon : coordFallback.lon,
        soma: 0
      };
    }

    acumulado[chave].soma += converterNumeroChuva_(celulas[idxValor]).valor;
    const mes = dataIso.slice(0, 7);
    mesesContagem[mes] = (mesesContagem[mes] || 0) + 1;
  }

  return finalizarRegistrosCsv_(acumulado, mesesContagem);
}

/**
 * Lê CSV resumido por dia (ex.: Data,Cidade Jardim (mm),Jardim São Paulo (mm),Média...).
 */
function agregarCsvResumoDiario_(linhas, idxCabecalho) {
  const sep = detectarDelimitadorCsv_(linhas[idxCabecalho]);
  const headersOrig = dividirLinhaCsv_(linhas[idxCabecalho], sep);
  const colunasEstacao = [];

  for (let c = 1; c < headersOrig.length; c++) {
    const bruto = String(headersOrig[c] || '').trim();
    const norm = normalizarTextoComparacao_(bruto);
    if (!bruto || norm.indexOf('MEDIA') !== -1 || norm.indexOf('TOTAL') !== -1) {
      continue;
    }
    const nomeLimpo = normalizarNomeEstacaoCanonico_(bruto.replace(/\s*\(mm\)\s*$/i, ''));
    if (nomeLimpo) {
      colunasEstacao.push({ idx: c, nome: nomeLimpo });
    }
  }

  const acumulado = {};
  const mesesContagem = {};

  for (let i = idxCabecalho + 1; i < linhas.length; i++) {
    const celulas = dividirLinhaCsv_(linhas[i], sep);
    const dataIso = normalizarDataIso_(celulas[0]);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dataIso)) {
      continue;
    }

    for (let k = 0; k < colunasEstacao.length; k++) {
      const col = colunasEstacao[k];
      const chave = dataIso + '||' + col.nome;
      const idMapeado = resolverIdPorCodigoCemaden_('', col.nome);
      const coordFallback = COORDENADAS_FALLBACK_SAO_CARLOS.porNome[normalizarTextoComparacao_(col.nome)] || CENTRO_SAO_CARLOS;

      acumulado[chave] = {
        dataIso: dataIso,
        id: idMapeado,
        nome: col.nome,
        latitude: coordFallback.lat,
        longitude: coordFallback.lon,
        soma: converterNumeroChuva_(celulas[col.idx]).valor
      };
    }

    const mes = dataIso.slice(0, 7);
    mesesContagem[mes] = (mesesContagem[mes] || 0) + 1;
  }

  return finalizarRegistrosCsv_(acumulado, mesesContagem);
}

/**
 * Converte mapa agregado de CSV para lista de registros padrão de Historico_Diario.
 */
function finalizarRegistrosCsv_(acumulado, mesesContagem) {
  const timestampIso = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, "yyyy-MM-dd'T'HH:mm:ssXXX");
  const datasSubstituir = {};
  const registros = [];

  const chaves = Object.keys(acumulado).sort();
  for (let i = 0; i < chaves.length; i++) {
    const item = acumulado[chaves[i]];
    const partes = item.dataIso.split('-');
    const medicaoBr = partes[2] + '/' + partes[1] + '/' + partes[0].slice(2) + ' 23:50';

    datasSubstituir[item.dataIso] = true;
    registros.push({
      dataColeta: item.dataIso,
      timestampColeta: timestampIso,
      id: item.id,
      nome: item.nome,
      municipio: CONFIG.MUNICIPIO_ALVO,
      uf: CONFIG.UF_ALVO,
      codIbge: CONFIG.COD_IBGE_SAO_CARLOS,
      latitude: item.latitude,
      longitude: item.longitude,
      acumulado24h: Number(item.soma.toFixed(2)),
      dataHoraMedicao: medicaoBr,
      fonte: 'CEMADEN_CSV_IMPORTADO'
    });
  }

  const meses = Object.keys(mesesContagem).sort().reverse();
  return {
    datasSubstituir: datasSubstituir,
    registros: registros,
    mesPrincipal: meses.length > 0 ? meses[0] : ''
  };
}

/**
 * Detecta ';' ou ',' na linha de cabeçalho CSV.
 */
function detectarDelimitadorCsv_(linha) {
  const qtdPontoVirgula = (linha.match(/;/g) || []).length;
  const qtdVirgula = (linha.match(/,/g) || []).length;
  return qtdPontoVirgula > qtdVirgula ? ';' : ',';
}

/**
 * Divide uma linha CSV respeitando campos entre aspas.
 */
function dividirLinhaCsv_(linha, separador) {
  const resultado = [];
  let atual = '';
  let emAspas = false;

  for (let i = 0; i < linha.length; i++) {
    const ch = linha.charAt(i);
    if (ch === '"') {
      if (emAspas && linha.charAt(i + 1) === '"') {
        atual += '"';
        i++;
      } else {
        emAspas = !emAspas;
      }
    } else if (ch === separador && !emAspas) {
      resultado.push(atual.trim());
      atual = '';
    } else {
      atual += ch;
    }
  }
  resultado.push(atual.trim());
  return resultado;
}

/**
 * Padroniza variações de grafia dos nomes das estações de São Carlos.
 */
function normalizarNomeEstacaoCanonico_(nome) {
  const limpo = String(nome || '').trim();
  const norm = normalizarTextoComparacao_(limpo);
  if (norm === 'JARDIM SAO PAULO') return 'Jardim São Paulo';
  if (norm === 'CIDADE JARDIM') return 'Cidade Jardim';
  if (norm === 'AGUA VERMELHA') return 'Agua Vermelha';
  return limpo;
}

/**
 * Mapeia códigos do CSV histórico do CEMADEN (ex.: 354890601A) para os IDs PCD.
 */
function resolverIdPorCodigoCemaden_(codEstacao, nomeEstacao) {
  const cod = String(codEstacao || '').trim().toUpperCase();
  if (cod === '354890601A') return '7273';
  if (cod === '354890602A') return '7274';

  const norm = normalizarTextoComparacao_(nomeEstacao);
  if (norm === 'JARDIM SAO PAULO') return '7273';
  if (norm === 'CIDADE JARDIM') return '7274';
  if (norm === 'AGUA VERMELHA') return '7275';
  return cod || '0';
}

/* ============================================================================
 * HORÁRIOS DAS CHUVAS NO DIA (API HORÁRIA CEMADEN EM HORÁRIO DE BRASÍLIA)
 * ============================================================================ */

/**
 * Busca os acumulados horários das estações ativas de São Carlos nas últimas 120h
 * no endpoint horário do CEMADEN, converte de UTC para America/Sao_Paulo (UTC-3),
 * sincroniza os totais diários (00:00–23:59) em Historico_Diario e retorna a grade
 * das 24 horas do dia selecionado + resumo do dia.
 *
 * @param {string} dataIsoOpcional Data no formato 'yyyy-MM-dd' (opcional).
 * @return {Object} Grade horária de 24h e dias disponíveis.
 */
function obterHorariosChuvaDia(dataIsoOpcional) {
  const estrutura = garantirEstruturaPlanilha_();
  let estacoesUltima = lerRegistrosAba_(estrutura.abaUltima);

  if (estacoesUltima.length === 0) {
    coletarDadosCemaden();
    estacoesUltima = lerRegistrosAba_(estrutura.abaUltima);
  }

  const agora = new Date();
  construirMapaInativas_(estacoesUltima, agora);

  const estacoesAtivas = estacoesUltima.filter(function (est) {
    return !est.inativa && est.id;
  });

  if (cemadenForaDoAr_('HORARIO')) {
    throw new Error(MSG_CEMADEN_FORA_DO_AR);
  }

  const resHorarios = buscarSeriesHorariasCemaden_(estacoesAtivas);
  if (resHorarios.totalSucesso === 0) {
    if (resHorarios.falhaDeRede || resHorarios.lento) {
      marcarCemadenForaDoAr_('HORARIO');
      throw new Error(MSG_CEMADEN_FORA_DO_AR);
    }
    throw new Error('Falha ao consultar os horários de chuva no CEMADEN. Tente novamente em alguns instantes.');
  }
  if (resHorarios.lento) {
    marcarCemadenForaDoAr_('HORARIO');
  } else {
    limparCemadenForaDoAr_('HORARIO');
  }

  // Mantém Historico_Diario sincronizado com os totais reais 00h–23h59 de Brasília
  const lockSync = LockService.getScriptLock();
  let bloqueioObtido = false;
  try {
    bloqueioObtido = lockSync.tryLock(5000);
    if (bloqueioObtido) {
      const resSync = sincronizarHistoricoPorHorario_(
        estrutura.abaHistorico,
        estacoesUltima,
        resHorarios.porDiaHoraEstacao,
        agora
      );
      if (resSync.sincronizado) {
        SpreadsheetApp.flush();
      }
    }
  } catch (erroSyncHorario) {
    Logger.log('Aviso ao sincronizar histórico em obterHorariosChuvaDia: ' + erroSyncHorario.message);
  } finally {
    if (bloqueioObtido) {
      lockSync.releaseLock();
    }
  }

  return montarPayloadHorariosDia_(
    resHorarios.porDiaHoraEstacao,
    resHorarios.estacoesLista,
    dataIsoOpcional,
    agora
  );
}

/**
 * Consulta o endpoint horário do CEMADEN em paralelo para as estações alvo,
 * com até 2 tentativas (retry automático apenas para estações que falharem).
 *
 * @param {Array<Object>} estacoesAlvo Lista de estações ativas com `id` e `nome`.
 * @return {{ porDiaHoraEstacao: Object, estacoesLista: Array<string>, totalSucesso: number }}
 */
function buscarSeriesHorariasCemaden_(estacoesAlvo) {
  const alvosBase = Array.isArray(estacoesAlvo) && estacoesAlvo.length > 0
    ? estacoesAlvo.filter(function (e) { return e && e.id; })
    : [];

  const alvos = alvosBase.length > 0
    ? alvosBase
    : [
        { id: '7274', nome: 'Cidade Jardim' },
        { id: '7273', nome: 'Jardim São Paulo' }
      ];

  const porDiaHoraEstacao = {};
  const estacoesConsultadasMapa = {};
  let totalSucesso = 0;
  let falhasDeRede = 0;
  let lento = false;

  let pendentes = alvos.map(function (alvo) {
    const nomeEst = normalizarNomeEstacaoCanonico_(alvo.nome || ('Estação ' + alvo.id));
    estacoesConsultadasMapa[nomeEst] = true;
    return { id: String(alvo.id), nome: nomeEst };
  });

  const MAX_TENTATIVAS = 2;
  for (let tentativa = 0; tentativa < MAX_TENTATIVAS && pendentes.length > 0; tentativa++) {
    if (tentativa > 0) {
      Utilities.sleep(800);
    }

    const requisicoes = pendentes.map(function (item) {
      return {
        url: CONFIG.URL_HORARIO_CEMADEN_BASE + encodeURIComponent(item.id) + '/' + CONFIG.JANELA_HORAS_CEMADEN,
        method: 'get',
        muteHttpExceptions: true,
        headers: { Accept: 'application/json' }
      };
    });

    let respostas = null;
    const inicioFetch = Date.now();
    try {
      respostas = UrlFetchApp.fetchAll(requisicoes);
      if (Date.now() - inicioFetch > SEGUNDOS_CEMADEN_LENTO * 1000) {
        lento = true;
      }
    } catch (erroRede) {
      Logger.log('Tentativa ' + (tentativa + 1) + ' fetchAll falhou: ' + erroRede.message);
      falhasDeRede++;
      // servidor inacessível: não adianta insistir (evita deixar o painel esperando)
      break;
    }

    const proximosPendentes = [];
    for (let i = 0; i < pendentes.length; i++) {
      const item = pendentes[i];
      const resp = respostas[i];

      if (!resp || resp.getResponseCode() < 200 || resp.getResponseCode() >= 300) {
        proximosPendentes.push(item);
        continue;
      }

      const texto = resp.getContentText('UTF-8') || '';
      if (!texto.trim()) {
        proximosPendentes.push(item);
        continue;
      }

      let payload;
      try {
        payload = JSON.parse(texto);
      } catch (_erroJson) {
        proximosPendentes.push(item);
        continue;
      }

      incorporarSerieHorariaCemaden_(payload, item.nome, porDiaHoraEstacao);
      totalSucesso++;
    }

    pendentes = proximosPendentes;
  }

  const estacoesLista = Object.keys(estacoesConsultadasMapa).sort(function (a, b) {
    return a.localeCompare(b, 'pt-BR');
  });

  return {
    porDiaHoraEstacao: porDiaHoraEstacao,
    estacoesLista: estacoesLista,
    totalSucesso: totalSucesso,
    falhaDeRede: falhasDeRede > 0,
    lento: lento
  };
}

/**
 * Consolida os acumulados horários (00:00–23:59 no fuso de Brasília) em registros
 * diários e atualiza Historico_Diario somente para dias completos + dia atual,
 * preservando intacto o dia de borda parcial da janela de 120h.
 */
function sincronizarHistoricoPorHorario_(abaHistorico, estacoesBase, porDiaHoraEstacao, agoraDate) {
  const agora = agoraDate || new Date();
  const hojeIso = Utilities.formatDate(agora, CONFIG.TIMEZONE, 'yyyy-MM-dd');
  const timestampIso = Utilities.formatDate(agora, CONFIG.TIMEZONE, "yyyy-MM-dd'T'HH:mm:ssXXX");

  const metaPorNome = {};
  const listaBase = Array.isArray(estacoesBase) ? estacoesBase : [];
  for (let i = 0; i < listaBase.length; i++) {
    const est = listaBase[i];
    const nomeCanon = normalizarNomeEstacaoCanonico_(est.nome);
    if (!nomeCanon) {
      continue;
    }
    metaPorNome[nomeCanon] = {
      id: est.id || resolverIdPorCodigoCemaden_('', nomeCanon),
      nome: nomeCanon,
      latitude: converterCoordenada_(est.latitude),
      longitude: converterCoordenada_(est.longitude)
    };
  }

  const datasOrdenadas = Object.keys(porDiaHoraEstacao || {}).sort();
  const datasSubstituir = {};
  const novosRegistros = [];

  for (let d = 0; d < datasOrdenadas.length; d++) {
    const dataIso = datasOrdenadas[d];
    const mapaHoras = porDiaHoraEstacao[dataIso] || {};
    const horasPresentes = Object.keys(mapaHoras).sort();

    // Protege contra sobrescrita do dia inicial da janela quando ainda incompleto (< 24h)
    if (dataIso < hojeIso && horasPresentes.length < 24) {
      continue;
    }

    const porEstacaoDia = {};
    for (let h = 0; h < horasPresentes.length; h++) {
      const hr = horasPresentes[h];
      const leiturasHora = mapaHoras[hr] || {};
      const estacoesHora = Object.keys(leiturasHora);

      for (let e = 0; e < estacoesHora.length; e++) {
        const nomeEst = estacoesHora[e];
        if (!porEstacaoDia[nomeEst]) {
          porEstacaoDia[nomeEst] = { soma: 0, ultimaHora: hr };
        }
        porEstacaoDia[nomeEst].soma += Number(leiturasHora[nomeEst]) || 0;
        if (hr > porEstacaoDia[nomeEst].ultimaHora) {
          porEstacaoDia[nomeEst].ultimaHora = hr;
        }
      }
    }

    const nomesEstacoesDia = Object.keys(porEstacaoDia).sort(function (a, b) {
      return a.localeCompare(b, 'pt-BR');
    });

    if (nomesEstacoesDia.length === 0) {
      continue;
    }

    datasSubstituir[dataIso] = true;
    const partes = dataIso.split('-');

    for (let k = 0; k < nomesEstacoesDia.length; k++) {
      const nomeEst = nomesEstacoesDia[k];
      const infoDia = porEstacaoDia[nomeEst];
      const meta = metaPorNome[nomeEst] || {};
      const coordFallback = COORDENADAS_FALLBACK_SAO_CARLOS.porNome[normalizarTextoComparacao_(nomeEst)] || CENTRO_SAO_CARLOS;
      const lat = meta.latitude !== null && meta.latitude !== undefined ? meta.latitude : coordFallback.lat;
      const lon = meta.longitude !== null && meta.longitude !== undefined ? meta.longitude : coordFallback.lon;
      const idEst = meta.id || resolverIdPorCodigoCemaden_('', nomeEst);
      const medicaoBr = partes[2] + '/' + partes[1] + '/' + partes[0].slice(2) + ' ' + infoDia.ultimaHora + ':59';

      novosRegistros.push({
        dataColeta: dataIso,
        timestampColeta: timestampIso,
        id: idEst,
        nome: nomeEst,
        municipio: CONFIG.MUNICIPIO_ALVO,
        uf: CONFIG.UF_ALVO,
        codIbge: CONFIG.COD_IBGE_SAO_CARLOS,
        latitude: lat,
        longitude: lon,
        acumulado24h: Number(infoDia.soma.toFixed(2)),
        dataHoraMedicao: medicaoBr,
        fonte: 'CEMADEN_HORARIO_DIARIO'
      });
    }
  }

  if (novosRegistros.length === 0) {
    return { sincronizado: false, semAlteracoes: true, datasAtualizadas: [] };
  }

  // Evita reescrita desnecessária quando os valores já estão idênticos na planilha
  const registrosAtuais = lerRegistrosAba_(abaHistorico).filter(function (reg) {
    return Boolean(datasSubstituir[reg.dataColeta]);
  });

  if (registrosAtuais.length === novosRegistros.length) {
    const assinatura = function (r) {
      return [
        r.dataColeta,
        normalizarNomeEstacaoCanonico_(r.nome),
        Number(r.acumulado24h).toFixed(2),
        r.fonte === 'CEMADEN_HORARIO_DIARIO' ? '1' : '0'
      ].join('||');
    };
    const mapaExistentes = {};
    for (let i = 0; i < registrosAtuais.length; i++) {
      const chave = assinatura(registrosAtuais[i]);
      mapaExistentes[chave] = (mapaExistentes[chave] || 0) + 1;
    }

    let identicos = true;
    for (let j = 0; j < novosRegistros.length; j++) {
      const chaveNova = assinatura(novosRegistros[j]);
      if (!mapaExistentes[chaveNova]) {
        identicos = false;
        break;
      }
      mapaExistentes[chaveNova] -= 1;
    }

    if (identicos) {
      return { sincronizado: false, semAlteracoes: true, datasAtualizadas: [] };
    }
  }

  mesclarRegistrosHistorico_(abaHistorico, datasSubstituir, novosRegistros);
  return {
    sincronizado: true,
    semAlteracoes: false,
    datasAtualizadas: Object.keys(datasSubstituir).sort(),
    totalRegistros: novosRegistros.length
  };
}

/**
 * Verifica se há registros recentes com fonte legada (acc24hr móvel) ou ausência
 * de registros nos últimos dias que exijam ressincronização automática pela API horária.
 */
function precisaSincronizarHistoricoHorario_(historicoCompleto, agoraDate) {
  const agora = agoraDate || new Date();
  const datasEsperadas = {};
  let limiteRecenteIso = '';

  for (let d = 0; d < 4; d++) {
    const dt = new Date(agora.getTime() - d * 24 * 60 * 60 * 1000);
    const iso = Utilities.formatDate(dt, CONFIG.TIMEZONE, 'yyyy-MM-dd');
    datasEsperadas[iso] = false;
    limiteRecenteIso = iso;
  }

  const limite5DiasIso = Utilities.formatDate(
    new Date(agora.getTime() - 4 * 24 * 60 * 60 * 1000),
    CONFIG.TIMEZONE,
    'yyyy-MM-dd'
  );
  if (!limiteRecenteIso || limite5DiasIso < limiteRecenteIso) {
    limiteRecenteIso = limite5DiasIso;
  }

  for (let i = 0; i < historicoCompleto.length; i++) {
    const reg = historicoCompleto[i];
    if (!reg.dataColeta) {
      continue;
    }
    if (datasEsperadas[reg.dataColeta] !== undefined) {
      datasEsperadas[reg.dataColeta] = true;
    }
    if (reg.dataColeta >= limiteRecenteIso) {
      const fonte = String(reg.fonte || '');
      const ehHorario = fonte.indexOf('CEMADEN_HORARIO_DIARIO') === 0;
      const ehCsv = fonte === 'CEMADEN_CSV_IMPORTADO';
      if (!ehHorario && !ehCsv) {
        return true;
      }
    }
  }

  const chavesEsperadas = Object.keys(datasEsperadas);
  for (let k = 0; k < chavesEsperadas.length; k++) {
    if (!datasEsperadas[chavesEsperadas[k]]) {
      return true;
    }
  }

  return false;
}

/**
 * Converte cada leitura (datas[d], horarios[h]) de UTC para America/Sao_Paulo
 * e registra no mapa porDiaHoraEstacao[dataLocal][horaLocal][nomeEst].
 */
function incorporarSerieHorariaCemaden_(payload, nomeEst, porDiaHoraEstacao) {
  if (!payload || !Array.isArray(payload.datas) || !Array.isArray(payload.horarios) || !Array.isArray(payload.acumulados)) {
    return;
  }

  for (let d = 0; d < payload.datas.length; d++) {
    const dataBr = String(payload.datas[d] || '').trim();
    const matchData = dataBr.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!matchData) {
      continue;
    }
    const diaUtc = Number(matchData[1]);
    const mesUtc = Number(matchData[2]);
    const anoUtc = Number(matchData[3]);

    const linhaAcum = Array.isArray(payload.acumulados[d]) ? payload.acumulados[d] : [];

    for (let h = 0; h < payload.horarios.length; h++) {
      const valorBruto = linhaAcum[h];
      if (valorBruto === null || valorBruto === undefined || valorBruto === '') {
        continue;
      }
      const num = Number(valorBruto);
      if (!isFinite(num) || num < 0) {
        continue;
      }

      const matchHora = String(payload.horarios[h] || '').match(/(\d{1,2})/);
      if (!matchHora) {
        continue;
      }
      const horaUtc = Number(matchHora[1]);
      const instante = new Date(Date.UTC(anoUtc, mesUtc - 1, diaUtc, horaUtc, 0, 0));

      const dataLocal = Utilities.formatDate(instante, CONFIG.TIMEZONE, 'yyyy-MM-dd');
      const horaLocal = Utilities.formatDate(instante, CONFIG.TIMEZONE, 'HH');

      if (!porDiaHoraEstacao[dataLocal]) {
        porDiaHoraEstacao[dataLocal] = {};
      }
      if (!porDiaHoraEstacao[dataLocal][horaLocal]) {
        porDiaHoraEstacao[dataLocal][horaLocal] = {};
      }

      porDiaHoraEstacao[dataLocal][horaLocal][nomeEst] = Number(num.toFixed(2));
    }
  }
}

/**
 * Monta os dias disponíveis, a grade contínua de 24 horas e o resumo de picos.
 */
function montarPayloadHorariosDia_(porDiaHoraEstacao, estacoesLista, dataIsoOpcional, agoraDate) {
  const hojeIso = Utilities.formatDate(agoraDate, CONFIG.TIMEZONE, 'yyyy-MM-dd');
  const ontemDate = new Date(agoraDate.getTime() - 24 * 60 * 60 * 1000);
  const ontemIso = Utilities.formatDate(ontemDate, CONFIG.TIMEZONE, 'yyyy-MM-dd');

  const datasBrutasDesc = Object.keys(porDiaHoraEstacao).sort().reverse();
  const datasOrdenadasDesc = datasBrutasDesc.filter(function (dataIso) {
    if (dataIso >= hojeIso) {
      return true;
    }
    const horasDia = Object.keys(porDiaHoraEstacao[dataIso] || {}).length;
    return horasDia >= 24;
  });

  const pedido = String(dataIsoOpcional || '').trim();
  const datasParaCalculo = datasOrdenadasDesc.length > 0 ? datasOrdenadasDesc : datasBrutasDesc;

  if (datasParaCalculo.length === 0) {
    return {
      sucesso: true,
      dataSelecionada: hojeIso,
      rotuloData: formatarRotuloDiaHorario_(hojeIso, hojeIso, ontemIso),
      diasDisponiveis: [],
      estacoes: estacoesLista,
      grade24h: [],
      resumo: {
        totalHorasComChuva: 0,
        primeiraHora: '',
        ultimaHora: '',
        horaPico: '',
        picoMm: 0,
        estacaoPico: '',
        totaisPorEstacao: {}
      }
    };
  }

  const diasDisponiveis = datasParaCalculo.map(function (dataIso) {
    const mapaHoras = porDiaHoraEstacao[dataIso] || {};
    let horasComChuva = 0;
    let maiorAcumuladoDia = 0;
    const somaEstacoesDia = {};

    Object.keys(mapaHoras).forEach(function (hr) {
      const porEst = mapaHoras[hr];
      let choveuNaHora = false;
      estacoesLista.forEach(function (nomeEst) {
        if (porEst[nomeEst] !== undefined) {
          const val = Number(porEst[nomeEst]) || 0;
          somaEstacoesDia[nomeEst] = (somaEstacoesDia[nomeEst] || 0) + val;
          if (val > 0) {
            choveuNaHora = true;
          }
        }
      });
      if (choveuNaHora) {
        horasComChuva++;
      }
    });

    Object.keys(somaEstacoesDia).forEach(function (nomeEst) {
      if (somaEstacoesDia[nomeEst] > maiorAcumuladoDia) {
        maiorAcumuladoDia = somaEstacoesDia[nomeEst];
      }
    });

    return {
      data: dataIso,
      rotulo: formatarRotuloDiaHorario_(dataIso, hojeIso, ontemIso),
      horasComChuva: horasComChuva,
      maiorAcumuladoDia: Number(maiorAcumuladoDia.toFixed(1))
    };
  });

  let dataSelecionada = '';
  if (pedido && porDiaHoraEstacao[pedido] && (pedido >= hojeIso || Object.keys(porDiaHoraEstacao[pedido]).length >= 24)) {
    dataSelecionada = pedido;
  } else if (porDiaHoraEstacao[hojeIso]) {
    dataSelecionada = hojeIso;
  } else {
    dataSelecionada = datasParaCalculo[0];
  }

  const mapaDia = porDiaHoraEstacao[dataSelecionada] || {};
  const grade24h = [];
  const totaisPorEstacao = {};
  estacoesLista.forEach(function (nomeEst) {
    totaisPorEstacao[nomeEst] = 0;
  });

  let totalHorasComChuva = 0;
  let primeiraHora = '';
  let ultimaHora = '';
  let horaPico = '';
  let picoMm = 0;
  let estacaoPico = '';

  for (let h = 0; h < 24; h++) {
    const horaStr = String(h).padStart(2, '0');
    const intervalo = horaStr + ':00 – ' + horaStr + ':59';
    const mapaHora = mapaDia[horaStr] || {};
    const porEstacao = {};

    let somaHora = 0;
    let qtdHora = 0;
    let maximaHora = 0;
    let estMaxHora = '';

    for (let j = 0; j < estacoesLista.length; j++) {
      const nomeEst = estacoesLista[j];
      if (mapaHora[nomeEst] !== undefined) {
        const val = Number(mapaHora[nomeEst]);
        porEstacao[nomeEst] = Number(val.toFixed(1));
        totaisPorEstacao[nomeEst] = Number((totaisPorEstacao[nomeEst] + val).toFixed(1));
        somaHora += val;
        qtdHora++;
        if (val > maximaHora) {
          maximaHora = val;
          estMaxHora = nomeEst;
        }
      } else {
        porEstacao[nomeEst] = null;
      }
    }

    const mediaHora = qtdHora > 0 ? Number((somaHora / qtdHora).toFixed(2)) : 0;
    const teveChuva = maximaHora > 0;

    if (teveChuva) {
      totalHorasComChuva++;
      if (!primeiraHora) {
        primeiraHora = intervalo;
      }
      ultimaHora = intervalo;
      if (maximaHora > picoMm) {
        picoMm = Number(maximaHora.toFixed(1));
        horaPico = intervalo;
        estacaoPico = estMaxHora;
      }
    }

    grade24h.push({
      hora: horaStr,
      rotuloHora: horaStr + 'h',
      intervalo: intervalo,
      porEstacao: porEstacao,
      media: Number(mediaHora.toFixed(1)),
      maxima: Number(maximaHora.toFixed(1)),
      temLeitura: qtdHora > 0,
      teveChuva: teveChuva,
      intensidade: classificarIntensidadeHora_(maximaHora)
    });
  }

  return {
    sucesso: true,
    dataSelecionada: dataSelecionada,
    rotuloData: formatarRotuloDiaHorario_(dataSelecionada, hojeIso, ontemIso),
    diasDisponiveis: diasDisponiveis,
    estacoes: estacoesLista,
    grade24h: grade24h,
    resumo: {
      totalHorasComChuva: totalHorasComChuva,
      primeiraHora: primeiraHora,
      ultimaHora: ultimaHora,
      horaPico: horaPico,
      picoMm: picoMm,
      estacaoPico: estacaoPico,
      totaisPorEstacao: totaisPorEstacao
    }
  };
}

/**
 * Classifica o volume horário em mm/h para exibição visual.
 */
function classificarIntensidadeHora_(mmHora) {
  if (mmHora > 30) return 'Muito forte';
  if (mmHora > 15) return 'Forte';
  if (mmHora > 5) return 'Moderada';
  if (mmHora > 0) return 'Fraca';
  return 'Sem chuva';
}

/**
 * Formata rótulo curto do dia para os botões de seleção ('Hoje (04/12)', 'Ontem (03/12)', '02/12').
 */
function formatarRotuloDiaHorario_(dataIso, hojeIso, ontemIso) {
  const partes = String(dataIso || '').split('-');
  const curto = partes.length === 3 ? (partes[2] + '/' + partes[1]) : dataIso;
  if (dataIso === hojeIso) return 'Hoje (' + curto + ')';
  if (dataIso === ontemIso) return 'Ontem (' + curto + ')';
  return curto;
}


/* =========================================================================
 * CEMADEN FORA DO AR
 * Quando o servidor do CEMADEN não responde, guarda um aviso por 5 min para
 * que o painel não fique esperando a cada abertura e mostre a mensagem certa.
 * ========================================================================= */
const MSG_CEMADEN_FORA_DO_AR = 'CEMADEN_FORA_DO_AR: o servidor de dados do CEMADEN está fora do ar no momento.';
const CHAVE_CEMADEN_FORA_DO_AR = 'CEMADEN_FORA_DO_AR';
const MINUTOS_CEMADEN_FORA_DO_AR = 5;
const SEGUNDOS_CEMADEN_LENTO = 20;

// servico: vazio = coleta principal; 'HORARIO' = série horária (servidor separado)
function chaveCemadenForaDoAr_(servico) {
  return CHAVE_CEMADEN_FORA_DO_AR + (servico ? '_' + servico : '');
}

function cemadenForaDoAr_(servico) {
  try {
    return CacheService.getScriptCache().get(chaveCemadenForaDoAr_(servico)) === '1';
  } catch (_e) {
    return false;
  }
}

function marcarCemadenForaDoAr_(servico) {
  try {
    CacheService.getScriptCache().put(chaveCemadenForaDoAr_(servico), '1', MINUTOS_CEMADEN_FORA_DO_AR * 60);
  } catch (_e) {
    // cache indisponível: segue sem o aviso
  }
}

function limparCemadenForaDoAr_(servico) {
  try {
    CacheService.getScriptCache().remove(chaveCemadenForaDoAr_(servico));
  } catch (_e) {
    // cache indisponível: nada a fazer
  }
}
