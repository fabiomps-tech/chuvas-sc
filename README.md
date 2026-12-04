# Pluviometria CEMADEN — São Carlos (SP)

**Acesso rápido ao painel (sem nome pessoal):** https://chuvas-saocarlos.netlify.app

Projeto completo em **Google Apps Script** (Web App + Google Sheets como banco de dados) para coletar diariamente os dados pluviométricos do **CEMADEN** exclusivamente para o município de **São Carlos (SP)** (código IBGE `3548906`), exibir um painel interativo com gráficos (acumulado 24h, histórico diário e série mensal por estação + média diária), mapa Leaflet, importador de CSV oficial do CEMADEN e exportação em **CSV** e **GeoJSON**.

---

## Estrutura do Projeto

```text
pluviometria-cemaden-sao-carlos/
├── README.md
├── .gitignore
├── docs/
│   └── index.html        # Redirecionamento curto via GitHub Pages para o Web App
└── src/
    ├── Code.gs           # Backend Apps Script, coleta CEMADEN, Sheets, gatilho, série mensal e exportadores
    ├── Index.html        # Painel responsivo (tema escuro), gráficos Chart.js e mapa Leaflet
    └── appsscript.json   # Manifesto V8, fuso America/Sao_Paulo e escopos OAuth
```

---

## Instalação Manual (Copiar e Colar no Google Sheets)

1. Crie uma nova planilha no **Google Sheets** (ex.: `Pluviometria CEMADEN São Carlos`).
2. No menu da planilha, acesse **Extensões → Apps Script**.
3. No editor do Apps Script:
   - Renomeie ou abra o arquivo `Código.gs` e substitua todo o conteúdo pelo código de `src/Code.gs`.
   - Clique em **+** ao lado de *Arquivos* → **HTML**, crie um arquivo chamado exatamente `Index` e cole o conteúdo de `src/Index.html`.
   - Vá em **Configurações do projeto** (ícone de engrenagem) e marque **Mostrar o arquivo de manifesto "appsscript.json" no editor**.
   - Volte ao **Editor**, abra `appsscript.json` e substitua pelo conteúdo de `src/appsscript.json`.
4. Salve o projeto (**Ctrl + S**).

---

## Instalação via `clasp` (CLI Oficial do Apps Script)

Pré-requisitos: Node.js instalado e `clasp` autenticado (`npm install -g @google/clasp` e `clasp login`).

1. Na pasta `pluviometria-cemaden-sao-carlos`, crie uma planilha vinculada e o projeto Apps Script:

   ```bash
   clasp create --type sheets --title "Pluviometria CEMADEN São Carlos" --rootDir ./src
   ```

   > Se você já tiver uma planilha criada, crie o arquivo `.clasp.json` na raiz do projeto com o `scriptId` dela:
   >
   > ```json
   > {
   >   "scriptId": "SEU_SCRIPT_ID_AQUI",
   >   "rootDir": "./src"
   > }
   > ```

2. Envie os arquivos para o Google Apps Script:

   ```bash
   clasp push
   ```

3. Abra o projeto no navegador para autorizar e implantar:

   ```bash
   clasp open
   ```

---

## Configuração Inicial e Gatilho Diário

1. No editor do Apps Script, selecione a função **`configurarProjeto`** na barra superior e clique em **Executar**.
2. Na primeira execução, conceda as permissões solicitadas (planilha, requisições externas e gatilhos).
3. O script irá automaticamente:
   - Criar as abas **`Historico_Diario`** e **`Ultima_Coleta`** com cabeçalhos congelados.
   - Executar a primeira coleta no CEMADEN filtrada para São Carlos (`3548906`).
   - Configurar um gatilho automático diário para **`coletarDadosCemaden`** às **23h** (`America/Sao_Paulo`), removendo gatilhos duplicados antes.

---

## Implantação do Web App

1. No editor do Apps Script, clique em **Implantar → Nova implantação**.
2. Em *Selecionar tipo*, escolha **App da Web**.
3. Configure:
   - **Executar como:** `Eu` (usuário que está implantando)
   - **Quem pode acessar:** `Qualquer pessoa` (ou restrinja à sua organização/conta Google, se preferir)
4. Clique em **Implantar** e abra a **URL do app da Web** gerada.

---

## Configuração Opcional da API Oficial PED

Por padrão, o projeto consulta o endpoint público do CEMADEN:

```text
https://resources.cemaden.gov.br/graficos/interativo/getJson2.php?uf=SP
```

Caso possua credencial da **Plataforma de Entrega de Dados (PED)** do CEMADEN, basta preencher a constante `PED_TOKEN` no topo de `src/Code.gs`:

```javascript
const PED_TOKEN = 'SEU_TOKEN_PED';
```

Quando preenchida, a coleta passa automaticamente a consultar:

```text
https://sws.cemaden.gov.br/PED/rest/pcds-acum/acumulados-recentes?codibge=3548906
```

### Observações Técnicas

- **Coordenadas no endpoint público:** O JSON público `getJson2.php?uf=SP` não inclui campos de latitude/longitude. O backend lê as coordenadas da API quando disponíveis (ex.: PED) e aplica automaticamente um mapa de fallback (`COORDENADAS_FALLBACK_SAO_CARLOS`) para as estações de São Carlos (`7273` Jardim São Paulo, `7274` Cidade Jardim e `7275` Água Vermelha), garantindo o funcionamento imediato do mapa Leaflet e da exportação GeoJSON (`EPSG:4326`) para QGIS.
- **Deduplicação diária:** Se a coleta for executada várias vezes no mesmo dia (`yyyy-MM-dd`), os registros daquela data em `Historico_Diario` são substituídos pelos valores mais recentes.
- **CSV compatível com Excel em português:** A exportação usa `;` como separador, vírgula decimal e BOM UTF-8 (`\uFEFF`).
