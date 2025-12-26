var cy;

// Paleta de cores para casamentos (1º azul, 2º verde, 3º roxo, etc)
const marriageColors = ['#2980b9', '#27ae60', '#8e44ad', '#e67e22', '#c0392b'];

document.addEventListener('DOMContentLoaded', function() {
    cy = cytoscape({
        container: document.getElementById('cy'),
        elements: [], // Começa vazio
        style: [
            // Estilo das Pessoas
            {
                selector: 'node[type="person"]',
                style: {
                    'shape': 'rectangle',
                    'width': '180px',
                    'height': 'data(height)', // Altura variável baseada no conteúdo
                    'background-color': '#fff',
                    'border-width': 2,
                    'border-color': '#333',
                    'border-radius': '8px',
                    'label': 'data(label)',
                    'text-wrap': 'wrap',
                    'text-valign': 'center',
                    'text-halign': 'center',
                    'font-size': '12px',
                    'color': '#333'
                }
            },
            // Estilo do Nó de União (O "ponto" invisível que liga o casal)
            {
                selector: 'node[type="marriage"]',
                style: {
                    'shape': 'ellipse',
                    'width': '10px',
                    'height': '10px',
                    'background-color': '#7f8c8d',
                    'label': ''
                }
            },
            // Arestas de Casamento (Linhas coloridas)
            {
                selector: 'edge[rel="spouse"]',
                style: {
                    'width': 3,
                    'line-color': 'data(color)',
                    'target-arrow-shape': 'none'
                }
            },
            // Arestas para Filhos (Linhas simples descendo da união)
            {
                selector: 'edge[rel="child"]',
                style: {
                    'width': 2,
                    'line-color': '#7f8c8d',
                    'target-arrow-shape': 'triangle',
                    'curve-style': 'taxi', // Linhas em ângulo reto
                    'taxi-direction': 'downward'
                }
            },
            // Feedback visual de seleção
            {
                selector: ':selected',
                style: {
                    'border-width': 4,
                    'border-color': '#f1c40f',
                    'line-color': '#f1c40f'
                }
            }
        ],
        layout: {
            name: 'dagre',
            rankDir: 'TB',
            spacingFactor: 1.2
        }
    });

    updateDropdowns();
});

// --- 1. GERENCIAMENTO DE CAMPOS VARIÁVEIS ---

function addFieldInput() {
    const container = document.getElementById('dynamicFieldsArea');
    const div = document.createElement('div');
    div.className = 'dynamic-row';
    
    div.innerHTML = `
        <input type="text" placeholder="Rótulo (ex: Nasc.)" class="field-key" style="width:40%">
        <input type="text" placeholder="Valor (ex: 1980)" class="field-val" style="width:60%">
    `;
    container.appendChild(div);
}

// --- 2. ADICIONAR PESSOA ---

function addPerson() {
    const name = document.getElementById('pName').value;
    if (!name) return alert("Digite o nome!");

    // Coleta campos dinâmicos
    let labelText = name;
    let extraHeight = 0;
    
    const rows = document.querySelectorAll('.dynamic-row');
    rows.forEach(row => {
        const key = row.querySelector('.field-key').value;
        const val = row.querySelector('.field-val').value;
        if(key && val) {
            labelText += `\n${key}: ${val}`;
            extraHeight += 15; // Aumenta o tamanho da caixa para caber texto
        }
    });

    const id = 'p_' + Date.now();

    cy.add({
        group: 'nodes',
        data: { 
            id: id, 
            name: name, // Nome puro para os selects
            label: labelText, // Texto completo para exibição
            type: 'person',
            height: 60 + extraHeight
        }
    });

    // Limpar form
    document.getElementById('pName').value = '';
    document.getElementById('dynamicFieldsArea').innerHTML = '';
    
    refreshLayout();
    updateDropdowns();
}

// --- 3. ADICIONAR CASAMENTO (LÓGICA DE CORES) ---

function addMarriage() {
    const p1 = document.getElementById('spouse1').value;
    const p2 = document.getElementById('spouse2').value;

    if (!p1 || !p2 || p1 === p2) return alert("Selecione duas pessoas diferentes.");

    // Define cor baseada no número de casamentos anteriores
    // Contamos quantas arestas 'spouse' o p1 e p2 já têm
    const node1 = cy.getElementById(p1);
    const count1 = node1.connectedEdges('[rel="spouse"]').length;
    
    // Escolhe a cor (0=azul, 1=verde, etc). Se passar do array, repete a última.
    const colorIndex = Math.min(count1, marriageColors.length - 1);
    const color = marriageColors[colorIndex];

    // Criamos um "Nó de Casamento" (Intersection Node)
    // Isso é vital para que os filhos saiam do "meio" do casal
    const marriageId = `m_${p1}_${p2}_${Date.now()}`;
    const marriageLabel = `União: ${node1.data('name')} & ...`; // Para facilitar leitura no select

    cy.add([
        { 
            group: 'nodes', 
            data: { id: marriageId, type: 'marriage', labelName: marriageLabel } 
        },
        { 
            group: 'edges', 
            data: { source: p1, target: marriageId, rel: 'spouse', color: color } 
        },
        { 
            group: 'edges', 
            data: { source: p2, target: marriageId, rel: 'spouse', color: color } 
        }
    ]);

    refreshLayout();
    updateDropdowns();
}

// --- 4. ADICIONAR FILHO ---

function addChild() {
    const marriageId = document.getElementById('marriageSelect').value;
    const childId = document.getElementById('childSelect').value;

    if (!marriageId || !childId) return alert("Selecione a união e o filho.");

    // Evita ciclos (filho não pode ser pai de si mesmo nem ancestral)
    // Verificação simplificada:
    if (cy.getElementById(childId).successors().contains(cy.getElementById(marriageId))) {
        return alert("Erro: Ciclo detectado. O filho não pode ser ancestral dos pais.");
    }

    cy.add({
        group: 'edges',
        data: { source: marriageId, target: childId, rel: 'child' }
    });

    refreshLayout();
}

// --- 5. DELETAR E UTILITÁRIOS ---

function deleteSelected() {
    const selected = cy.$(':selected');
    if (selected.length === 0) return alert("Clique em um retângulo para selecionar.");
    
    // Remove o nó e arestas associadas
    cy.remove(selected);
    
    // Limpeza: Se um nó de casamento ficar sem pais ou sem filhos, pode querer removê-lo?
    // Por simplicidade, vamos manter, mas idealmente limparíamos nós 'marriage' órfãos.
    
    updateDropdowns();
}

function refreshLayout() {
    cy.layout({ 
        name: 'dagre', 
        rankDir: 'TB', 
        padding: 40,
        animate: true 
    }).run();
}

// --- PERSISTÊNCIA E EXPORTAÇÃO ---

/**
 * Salva o estado atual do organograma em um arquivo JSON.
 */
function saveJson() {
    const graphData = {
        elements: cy.elements().jsons(),
        version: 'genealogy_v1'
    };
    
    const jsonString = JSON.stringify(graphData, null, 2);
    
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = 'organograma_genealogico.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    
    URL.revokeObjectURL(url);
    alert("Organograma salvo com sucesso em organograma_genealogico.json!");
}

/**
 * Inicia o carregamento do arquivo JSON selecionado.
 */
function loadJsonFile() {
    const fileInput = document.getElementById('jsonFile');
    const file = fileInput.files[0];

    if (!file) {
        alert("Selecione um arquivo JSON para carregar.");
        return;
    }

    const reader = new FileReader();
    reader.onload = function(event) {
        try {
            const json = JSON.parse(event.target.result);
            processLoadedJson(json);
        } catch (e) {
            alert("Erro ao ler o arquivo: Certifique-se de que é um JSON válido.");
            console.error(e);
        }
    };
    reader.readAsText(file);
}

/**
 * Realiza uma validação básica da estrutura do JSON.
 */
function validateJson(json) {
    if (!json || typeof json !== 'object') return false;
    if (!Array.isArray(json.elements)) return false;
    
    const structureValid = json.elements.every(el => typeof el.data === 'object');
    if (!structureValid) {
        console.error("Alguns elementos não possuem a estrutura de dados (data) correta.");
        return false;
    }

    return true;
}

/**
 * Processa o objeto JSON carregado, valida e insere no Cytoscape.
 */
function processLoadedJson(json) {
    if (!validateJson(json)) {
        alert("O organograma não está correto. A estrutura do JSON é inválida ou incompleta.");
        return;
    }

    cy.remove(cy.elements());
    cy.add(json.elements);
    
    refreshLayout();
    updateDropdowns();
    alert("Organograma carregado e pronto para edição!");
    
    document.getElementById('jsonFile').value = '';
}

/**
 * Exporta o organograma em formato PNG ou PDF.
 */
function exportChart(format) {
    if (format === 'png') {
        const png = cy.png({ full: true, scale: 2 });
        const a = document.createElement('a');
        a.href = png;
        a.download = 'organograma_genealogico.png';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    } else if (format === 'pdf') {
        exportPdf();
    }
}

/**
 * Gera e baixa o PDF usando jsPDF.
 */
function exportPdf() {
    if (typeof jspdf === 'undefined' || !jspdf.jsPDF) {
        alert("A biblioteca jsPDF não foi carregada corretamente.");
        return;
    }

    const doc = new jspdf.jsPDF({
        orientation: 'landscape',
        unit: 'px',
        format: 'a4'
    });

    const imgData = cy.png({ full: true, scale: 2 }); 
    const imgWidth = doc.internal.pageSize.getWidth();
    const imgHeight = doc.internal.pageSize.getHeight();
    
    // Ajusta a imagem para caber na página A4 horizontal
    doc.addImage(imgData, 'PNG', 0, 0, imgWidth, imgHeight * (imgWidth / cy.width()));
    doc.save('organograma_genealogico.pdf');
}



function updateDropdowns() {
    const pList = cy.nodes('[type="person"]');
    const mList = cy.nodes('[type="marriage"]');

    const s1 = document.getElementById('spouse1');
    const s2 = document.getElementById('spouse2');
    const cSelect = document.getElementById('childSelect');
    const mSelect = document.getElementById('marriageSelect');

    // Helper para popular
    const populate = (select, elements, isMarriage = false) => {
        select.innerHTML = '';
        const defOpt = document.createElement('option');
        defOpt.text = "Selecione...";
        defOpt.value = "";
        select.add(defOpt);

        elements.forEach(ele => {
            const opt = document.createElement('option');
            opt.value = ele.id();
            // Se for casamento, pegamos o labelName especial, se for pessoa, o nome
            opt.text = isMarriage ? ele.data('labelName') : ele.data('name');
            select.add(opt);
        });
    };

    populate(s1, pList);
    populate(s2, pList);
    populate(cSelect, pList);
    populate(mSelect, mList, true);
}