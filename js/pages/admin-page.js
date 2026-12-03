import { logout, estaAutenticado } from '../services/auth.service.js';
import { 
    listarQuadras, 
    buscarQuadraPorId, 
    cadastrarQuadra, 
    atualizarQuadra, 
    deletarQuadra 
} from '../services/quadras.service.js';
import { 
    listarPontosColetaAdmin, 
    cadastrarPontoColeta, 
    atualizarPontoColeta,   
    deletarPontoColeta 
} from '../services/pontos-coleta.service.js';
import { 
    listarSugestoes, 
    aprovarSugestao 
} from '../services/sugestoes.service.js';
import {
    listarUsuarios,
    buscarUsuarioPorId,
    listarResponsaveisDisponiveis,
    criarUsuario,
    atualizarUsuario,
    deletarUsuario
} from '../services/userservice.js';

let quadrasCache = [];
let pontosCache = [];
let sugestoesCache = [];
let usuariosCache = [];
let sugestaoSelecionadaId = null;

document.addEventListener('DOMContentLoaded', () => {
    if (typeof estaAutenticado === 'function' && !estaAutenticado()) {
        window.location.href = 'login.html';
        return;
    }

    const uName = document.getElementById('uName');
    if (uName) uName.textContent = localStorage.getItem('userName') || 'Admin';
    document.getElementById('btnLogout')?.addEventListener('click', logout);

    const sidebar = document.getElementById('adminSidebar');
    document.getElementById('btnToggleMenu')?.addEventListener('click', () => {
        sidebar?.classList.toggle('aberta');
    });

    configurarMenuSidebar();

    document.querySelectorAll('.btn-fechar-dialog').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const modalId = e.currentTarget.dataset.modal;
            if (modalId) fecharModal(document.getElementById(modalId));
        });
    });

    carregarQuadras();
    carregarPontos();
    carregarSugestoes();
    carregarUsuarios();

    // Quadras
    document.getElementById('qCep')?.addEventListener('blur', buscarEnderecoPorCep);
    document.getElementById('qCep')?.addEventListener('input', formatarMascaraCep);
    document.getElementById('btnNovaQuadra')?.addEventListener('click', () => abrirModalQuadra());
    document.getElementById('formQuadra')?.addEventListener('submit', handleSalvarQuadra);
    document.getElementById('filtro-quadras')?.addEventListener('input', (e) => filtrarQuadras(e.target.value));

    // Pontos de Doação
    document.getElementById('btnNovoPonto')?.addEventListener('click', () => abrirModalPonto());
    document.getElementById('formPonto')?.addEventListener('submit', handleSalvarPonto);
    document.getElementById('filtro-pontos')?.addEventListener('input', (e) => filtrarPontos(e.target.value));

    // Sugestões
    document.getElementById('btnConfirmarAprovacao')?.addEventListener('click', handleAprovarSugestao);
    document.getElementById('filtro-sugestoes')?.addEventListener('input', (e) => filtrarSugestoes(e.target.value));

    // Usuários
    document.getElementById('btnNovoUsuario')?.addEventListener('click', () => abrirModalUsuario());
    document.getElementById('formUsuario')?.addEventListener('submit', handleSalvarUsuario);
    document.getElementById('filtro-usuarios')?.addEventListener('input', aplicarFiltrosUsuarios);
    document.getElementById('filtro-role-usuario')?.addEventListener('change', aplicarFiltrosUsuarios);
});

function formatarMascaraCep(e) {
    let v = e.target.value.replace(/\D/g, '');
    if (v.length > 5) {
        v = v.substring(0, 5) + '-' + v.substring(5, 8);
    }
    e.target.value = v;
}

async function buscarEnderecoPorCep(e) {
    const cep = e.target.value.replace(/\D/g, '');
    if (cep.length !== 8) return;

    try {
        const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
        const dados = await response.json();

        if (dados.erro) {
            alert('CEP não encontrado.');
            return;
        }

        if (dados.logradouro) {
            document.getElementById('qEndereco').value = `${dados.logradouro}, ${dados.bairro || ''}`.trim();
        }
        if (dados.bairro) {
            document.getElementById('qBairro').value = dados.bairro;
        }
    } catch (err) {
        console.error('Erro ao consultar CEP:', err);
    }
}

function abrirModalDialog(dialogEl) {
    if (!dialogEl) return;
    if (typeof dialogEl.showModal === 'function') {
        dialogEl.showModal();
    } else {
        dialogEl.setAttribute('open', 'true');
    }
}

function fecharModal(dialogEl) {
    if (!dialogEl) return;
    if (typeof dialogEl.close === 'function') {
        dialogEl.close();
    } else {
        dialogEl.removeAttribute('open');
    }
}

function configurarMenuSidebar() {
    const botoes = document.querySelectorAll('.admin-nav-item');
    const secoes = ['sec-quadras', 'sec-sugestoes', 'sec-pontos', 'sec-usuarios'];
    const titulo = document.getElementById('tituloPagina');

    const titulos = {
        'sec-quadras': 'Quadras do Mapa',
        'sec-sugestoes': 'Sugestões Recebidas',
        'sec-pontos': 'Pontos de Doação',
        'sec-usuarios': 'Gerenciamento de Usuários'
    };

    botoes.forEach(btn => {
        btn.addEventListener('click', () => {
            botoes.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            const targetId = btn.dataset.tab;
            secoes.forEach(secId => {
                const el = document.getElementById(secId);
                if (el) el.hidden = secId !== targetId;
            });

            if (titulo && titulos[targetId]) {
                titulo.textContent = titulos[targetId];
            }

            document.getElementById('adminSidebar')?.classList.remove('aberta');
        });
    });
}

/* =========================================================
   GERENCIAMENTO DE USUÁRIOS
   ========================================================= */
async function carregarUsuarios() {
    const listaEl = document.getElementById('lista-usuarios');
    const contEl = document.getElementById('cont-usuarios');
    if (!listaEl) return;

    try {
        usuariosCache = await listarUsuarios();
        if (contEl) contEl.textContent = usuariosCache.length;
        aplicarFiltrosUsuarios();
    } catch (err) {
        listaEl.innerHTML = `<li class="vazio"><p style="color:var(--admin-danger);">Erro ao carregar usuários: ${err.message}</p></li>`;
    }
}

function formatarBadgeRole(role) {
    const mapa = {
        ADMIN: { label: 'ADMIN', bg: 'rgba(239, 68, 68, 0.15)', color: '#f87171' },
        LIDER: { label: 'LÍDER', bg: 'rgba(245, 158, 11, 0.15)', color: '#fbbf24' },
        USUARIO: { label: 'USUÁRIO', bg: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8' }
    };
    const cfg = mapa[role] || mapa.USUARIO;
    return `<span style="padding: 3px 8px; border-radius: 6px; font-size: 11px; font-weight: 700; background: ${cfg.bg}; color: ${cfg.color};">${cfg.label}</span>`;
}

function renderizarUsuarios(lista) {
    const listaEl = document.getElementById('lista-usuarios');
    if (!listaEl) return;
    listaEl.innerHTML = '';

    if (!lista || lista.length === 0) {
        listaEl.innerHTML = '<li class="vazio"><p>Nenhum usuário encontrado.</p></li>';
        return;
    }

    const userIdLogado = localStorage.getItem('userId');

    lista.forEach(u => {
        const ehProprioUsuario = userIdLogado && u.idUsuario === userIdLogado;
        const dataFormatada = u.dataCriacao
            ? new Date(u.dataCriacao).toLocaleDateString('pt-BR')
            : '-';

        const li = document.createElement('li');
        li.className = 'linha';
        li.innerHTML = `
            <div style="width: 48px; height: 48px; border-radius: 50%; background: rgba(255,255,255,0.08); display: grid; place-items: center; font-weight: 700; font-size: 18px;">
                ${(u.name || '?').charAt(0).toUpperCase()}
            </div>
            <div class="linha__info">
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                    <span class="linha__nome">${u.name}</span>
                    ${formatarBadgeRole(u.role)}
                    ${ehProprioUsuario ? '<span style="font-size:11px; opacity:0.7;">(Você)</span>' : ''}
                </div>
                <span class="linha__meta">${u.email} · Criado em ${dataFormatada}</span>
            </div>
            <div class="linha__acoes" onclick="event.stopPropagation()">
                <button type="button" class="btn btn--claro btn-editar-usuario">Editar</button>
                ${!ehProprioUsuario
                    ? `<button type="button" class="btn btn--claro btn-excluir-usuario" style="color:var(--admin-danger);">Excluir</button>`
                    : ''
                }
            </div>
        `;

        li.addEventListener('click', () => exibirDetalhesUsuario(u));
        li.querySelector('.btn-editar-usuario').addEventListener('click', () => handleEditarUsuario(u.idUsuario));
        li.querySelector('.btn-excluir-usuario')?.addEventListener('click', () => handleExcluirUsuario(u));

        listaEl.appendChild(li);
    });
}

function aplicarFiltrosUsuarios() {
    const termo = (document.getElementById('filtro-usuarios')?.value || '').toLowerCase().trim();
    const roleFiltro = document.getElementById('filtro-role-usuario')?.value || '';

    const filtrados = usuariosCache.filter(u => {
        const bateTexto = !termo ||
            (u.name && u.name.toLowerCase().includes(termo)) ||
            (u.email && u.email.toLowerCase().includes(termo));
        const bateRole = !roleFiltro || u.role === roleFiltro;
        return bateTexto && bateRole;
    });

    renderizarUsuarios(filtrados);
}

function abrirModalUsuario(usuario = null) {
    const modal = document.getElementById('modalUsuario');
    if (!modal) return;

    const ehEdicao = Boolean(usuario);
    document.getElementById('uId').value = ehEdicao ? usuario.idUsuario : '';
    document.getElementById('uNomeInput').value = ehEdicao ? usuario.name : '';
    document.getElementById('uEmailInput').value = ehEdicao ? usuario.email : '';
    document.getElementById('uRoleInput').value = ehEdicao ? usuario.role : 'USUARIO';

    const inputSenha = document.getElementById('uSenhaInput');
    const dicaSenha = document.getElementById('dicaSenhaUsuario');
    const labelSenha = document.getElementById('labelSenhaUsuario');

    inputSenha.value = '';
    inputSenha.required = !ehEdicao;
    if (dicaSenha) dicaSenha.hidden = !ehEdicao;
    if (labelSenha) labelSenha.textContent = ehEdicao ? 'Nova Senha (opcional)' : 'Senha';

    const titulo = document.getElementById('modalUsuarioTitulo');
    if (titulo) titulo.textContent = ehEdicao ? 'Editar usuário' : 'Novo usuário';

    abrirModalDialog(modal);
}

async function handleEditarUsuario(id) {
    try {
        const usuario = await buscarUsuarioPorId(id);
        abrirModalUsuario(usuario);
    } catch (err) {
        alert(`Erro ao carregar dados do usuário: ${err.message}`);
    }
}

async function handleSalvarUsuario(e) {
    e.preventDefault();
    const id = document.getElementById('uId').value;
    const modal = document.getElementById('modalUsuario');

    const payload = {
        name: document.getElementById('uNomeInput').value.trim(),
        email: document.getElementById('uEmailInput').value.trim(),
        role: document.getElementById('uRoleInput').value
    };

    const senha = document.getElementById('uSenhaInput').value;
    if (senha) {
        payload.passwords = senha;
    }

    try {
        if (id) {
            await atualizarUsuario(id, payload);
        } else {
            await criarUsuario(payload);
        }

        fecharModal(modal);
        await carregarUsuarios();
    } catch (err) {
        alert(`Erro ao salvar usuário: ${err.message}`);
    }
}

async function handleExcluirUsuario(usuario) {
    if (confirm(`Deseja realmente excluir permanentemente o usuário "${usuario.name}" (${usuario.email})?`)) {
        try {
            await deletarUsuario(usuario.idUsuario);
            await carregarUsuarios();
        } catch (err) {
            alert(`Erro ao excluir usuário: ${err.message}`);
        }
    }
}

function exibirDetalhesUsuario(u) {
    const modal = document.getElementById('modalDetalheAdmin');
    const conteudo = document.getElementById('conteudoDetalheAdmin');
    const divMidia = document.getElementById('modalDetalheMidia');
    const imgFoto = document.getElementById('modalDetalheFoto');
    const tituloEl = document.getElementById('modalDetalheTitulo');

    if (tituloEl) tituloEl.textContent = `Usuário: ${u.name}`;

    if (divMidia && imgFoto) {
        imgFoto.style.display = 'none';
        divMidia.innerHTML = '<span style="font-size: 32px;">👤</span>';
        divMidia.classList.add('visualizacao-midia--fallback');
        modal?.classList.remove('dialog-sem-imagem');
    }

    const dataFormatada = u.dataCriacao
        ? new Date(u.dataCriacao).toLocaleString('pt-BR')
        : 'Não registrada';

    if (conteudo) {
        conteudo.innerHTML = `
            <div class="grid-detalhes">
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Nome</span>
                    <span class="card-detalhe-item__valor">${u.name}</span>
                </div>
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">E-mail</span>
                    <span class="card-detalhe-item__valor">${u.email}</span>
                </div>
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Permissão (Role)</span>
                    <span class="card-detalhe-item__valor">${formatarBadgeRole(u.role)}</span>
                </div>
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Data de Cadastro</span>
                    <span class="card-detalhe-item__valor">${dataFormatada}</span>
                </div>
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">ID do Usuário</span>
                    <span class="card-detalhe-item__valor" style="font-size: 12px;">${u.idUsuario}</span>
                </div>
            </div>
        `;
    }

    abrirModalDialog(modal);
}

/* =========================================================
   GERENCIAMENTO DE QUADRAS
   ========================================================= */
async function carregarQuadras() {
    const listaEl = document.getElementById('lista-quadras');
    const contEl = document.getElementById('cont-quadras');
    if (!listaEl) return;

    try {
        quadrasCache = await listarQuadras();
        if (contEl) contEl.textContent = quadrasCache.length;
        renderizarQuadras(quadrasCache);
    } catch (err) {
        listaEl.innerHTML = `<li class="vazio"><p style="color:var(--admin-danger);">Erro ao carregar quadras: ${err.message}</p></li>`;
    }
}

function renderizarQuadras(lista) {
    const listaEl = document.getElementById('lista-quadras');
    if (!listaEl) return;
    listaEl.innerHTML = '';

    if (!lista || lista.length === 0) {
        listaEl.innerHTML = '<li class="vazio"><p>Nenhuma quadra encontrada.</p></li>';
        return;
    }

    lista.forEach(q => {
        const fotoUrl = (q.imagens && q.imagens.length > 0) 
            ? (q.imagens[0].urlMinio || q.imagens[0]) 
            : (q.fotos && q.fotos.length > 0 ? (q.fotos[0].urlMinio || q.fotos[0]) : 'https://via.placeholder.com/100x80?text=Sem+Foto');

        const li = document.createElement('li');
        li.className = 'linha';
        li.innerHTML = `
            <img class="linha__foto" src="${fotoUrl}" alt="${q.nome}">
            <div class="linha__info">
                <span class="linha__nome">${q.nome}</span>
                <span class="linha__meta">${q.bairroRegiao || q.endereco || '-'}</span>
            </div>
            <div class="linha__acoes" onclick="event.stopPropagation()">
                <button type="button" class="btn btn--claro btn-editar">Editar</button>
                <button type="button" class="btn btn--claro btn-excluir" style="color:var(--admin-danger);">Excluir</button>
            </div>
        `;

        li.addEventListener('click', () => exibirDetalhesQuadra(q));
        li.querySelector('.btn-editar').addEventListener('click', () => handleEditarQuadra(q.idQuadra || q.id));
        li.querySelector('.btn-excluir').addEventListener('click', () => handleExcluirQuadra(q.idQuadra || q.id));

        listaEl.appendChild(li);
    });
}

function filtrarQuadras(termo) {
    const t = termo.toLowerCase().trim();
    const filtradas = quadrasCache.filter(q => 
        (q.nome && q.nome.toLowerCase().includes(t)) || 
        (q.bairroRegiao && q.bairroRegiao.toLowerCase().includes(t)) ||
        (q.endereco && q.endereco.toLowerCase().includes(t))
    );
    renderizarQuadras(filtradas);
}

function abrirModalQuadra(quadra = null) {
    const modal = document.getElementById('modalQuadra');
    if (!modal) return;
    
    document.getElementById('qId').value = quadra ? (quadra.idQuadra || quadra.id) : '';
    document.getElementById('qNome').value = quadra ? quadra.nome : '';
    document.getElementById('qEndereco').value = quadra ? quadra.endereco : '';
    document.getElementById('qBairro').value = quadra ? (quadra.bairroRegiao || '') : '';
    document.getElementById('qDescricao').value = quadra ? (quadra.descricao || '') : '';

    document.getElementById('qPiso').value = quadra ? (quadra.tipoPiso || 'CIMENTO') : 'CIMENTO';
    document.getElementById('qCobertura').value = quadra ? (quadra.cobertura || 'DESCOBERTA') : 'DESCOBERTA';

    document.getElementById('qLatitude').value = (quadra && quadra.latitude != null) ? quadra.latitude : '';
    document.getElementById('qLongitude').value = (quadra && quadra.longitude != null) ? quadra.longitude : '';

    document.getElementById('qIluminacao').checked = quadra ? (quadra.iluminacao ?? false) : false;
    document.getElementById('qAcessibilidade').checked = quadra ? (quadra.acessibilidade ?? false) : false;
    document.getElementById('qBanheiro').checked = quadra ? (quadra.banheiro ?? false) : false;
    document.getElementById('qBebedouro').checked = quadra ? (quadra.bebedouro ?? false) : false;

    const divFotos = document.getElementById('divFotos');
    if (divFotos) divFotos.style.display = quadra ? 'none' : 'block';

    const modalTitulo = document.getElementById('modalTitulo');
    if (modalTitulo) modalTitulo.textContent = quadra ? 'Editar quadra' : 'Nova quadra';

    abrirModalDialog(modal);
}

async function handleEditarQuadra(id) {
    try {
        const quadra = await buscarQuadraPorId(id);
        abrirModalQuadra(quadra);
    } catch (err) {
        alert(`Erro ao carregar dados da quadra: ${err.message}`);
    }
}

async function handleSalvarQuadra(e) {
    e.preventDefault();
    const id = document.getElementById('qId').value;
    const modal = document.getElementById('modalQuadra');

    const latRaw = document.getElementById('qLatitude').value;
    const lngRaw = document.getElementById('qLongitude').value;

    const dadosQuadra = {
        nome: document.getElementById('qNome').value,
        endereco: document.getElementById('qEndereco').value,
        bairroRegiao: document.getElementById('qBairro').value,
        descricao: document.getElementById('qDescricao').value,
        tipoPiso: document.getElementById('qPiso').value,
        cobertura: document.getElementById('qCobertura').value,
        latitude: latRaw !== '' ? parseFloat(latRaw) : null,
        longitude: lngRaw !== '' ? parseFloat(lngRaw) : null,
        iluminacao: document.getElementById('qIluminacao').checked,
        acessibilidade: document.getElementById('qAcessibilidade').checked,
        banheiro: document.getElementById('qBanheiro').checked,
        bebedouro: document.getElementById('qBebedouro').checked
    };

    try {
        if (id) {
            await atualizarQuadra(id, { ...dadosQuadra, ativa: true });
        } else {
            const formData = new FormData();
            formData.append('dados', new Blob([JSON.stringify(dadosQuadra)], { type: 'application/json' }));

            const inputFotos = document.getElementById('qFotos');
            if (inputFotos && inputFotos.files) {
                for (let i = 0; i < inputFotos.files.length; i++) {
                    formData.append('fotos', inputFotos.files[i]);
                }
            }

            await cadastrarQuadra(formData);
        }

        fecharModal(modal);
        await carregarQuadras();
    } catch (err) {
        alert(`Erro ao salvar quadra: ${err.message}`);
    }
}

async function handleExcluirQuadra(id) {
    if (confirm('Deseja realmente desativar esta quadra?')) {
        try {
            await deletarQuadra(id);
            await carregarQuadras();
        } catch (err) {
            alert(`Erro ao excluir quadra: ${err.message}`);
        }
    }
}

function exibirDetalhesQuadra(q) {
    const modal = document.getElementById('modalDetalheAdmin');
    const conteudo = document.getElementById('conteudoDetalheAdmin');
    const divMidia = document.getElementById('modalDetalheMidia');
    const imgFoto = document.getElementById('modalDetalheFoto');

    const tituloEl = document.getElementById('modalDetalheTitulo');
    if (tituloEl) tituloEl.textContent = `Quadra: ${q.nome}`;

    const fotoUrl = (q.imagens && q.imagens.length > 0) 
        ? (q.imagens[0].urlMinio || q.imagens[0]) 
        : (q.fotos && q.fotos.length > 0 ? (q.fotos[0].urlMinio || q.fotos[0]) : '');

    if (divMidia && imgFoto) {
        if (fotoUrl) {
            imgFoto.src = fotoUrl;
            imgFoto.style.display = 'block';
            divMidia.classList.remove('visualizacao-midia--fallback');
            modal?.classList.remove('dialog-sem-imagem');
        } else {
            imgFoto.style.display = 'none';
            divMidia.innerHTML = '<span style="font-size: 32px;">🏟️</span>';
            divMidia.classList.add('visualizacao-midia--fallback');
            modal?.classList.remove('dialog-sem-imagem');
        }
    }

    if (conteudo) {
        conteudo.innerHTML = `
            <div class="grid-detalhes">
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Nome</span>
                    <span class="card-detalhe-item__valor">${q.nome}</span>
                </div>
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Bairro / Região</span>
                    <span class="card-detalhe-item__valor">${q.bairroRegiao || 'Não informado'}</span>
                </div>
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Endereço</span>
                    <span class="card-detalhe-item__valor">${q.endereco || '-'}</span>
                </div>
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Piso / Cobertura</span>
                    <span class="card-detalhe-item__valor">${q.tipoPiso || '-'} (${q.cobertura || '-'})</span>
                </div>
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Recursos Presentes</span>
                    <span class="card-detalhe-item__valor">
                        ${q.iluminacao ? '💡 Iluminação Noturna | ' : ''}
                        ${q.acessibilidade ? '♿ Acessibilidade | ' : ''}
                        ${q.banheiro ? '🚻 Banheiro | ' : ''}
                        ${q.bebedouro ? '🚰 Bebedouro' : ''}
                        ${(!q.iluminacao && !q.acessibilidade && !q.banheiro && !q.bebedouro) ? 'Nenhum recurso cadastrado' : ''}
                    </span>
                </div>
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Descrição</span>
                    <span class="card-detalhe-item__valor">${q.descricao || 'Sem descrição cadastrada'}</span>
                </div>
            </div>
        `;
    }

    abrirModalDialog(modal);
}

/* =========================================================
   GERENCIAMENTO DE SUGESTÕES
   ========================================================= */
async function carregarSugestoes() {
    const listaEl = document.getElementById('lista-sugestoes');
    const contEl = document.getElementById('cont-sugestoes');
    if (!listaEl) return;

    try {
        sugestoesCache = await listarSugestoes();
        const pendentes = sugestoesCache.filter(s => s.status === 'PENDENTE');
        if (contEl) contEl.textContent = pendentes.length;
        renderizarSugestoes(sugestoesCache);
    } catch (err) {
        listaEl.innerHTML = `<li class="vazio"><p style="color:var(--admin-danger);">Erro ao carregar sugestões: ${err.message}</p></li>`;
    }
}

function renderizarSugestoes(lista) {
    const listaEl = document.getElementById('lista-sugestoes');
    if (!listaEl) return;
    listaEl.innerHTML = '';

    if (!lista || lista.length === 0) {
        listaEl.innerHTML = '<li class="vazio"><p>Nenhuma sugestão cadastrada.</p></li>';
        return;
    }

    lista.forEach(s => {
        const fotoUrl = (s.imagens && s.imagens.length > 0)
            ? (s.imagens[0].urlMinio || s.imagens[0])
            : (s.fotos && s.fotos.length > 0 ? (s.fotos[0].urlMinio || s.fotos[0]) : 'https://via.placeholder.com/100x80?text=Sem+Foto');

        const ehPendente = s.status === 'PENDENTE';

        const li = document.createElement('li');
        li.className = 'linha';
        li.innerHTML = `
            <img class="linha__foto" src="${fotoUrl}" alt="${s.nome}">
            <div class="linha__info">
                <span class="linha__nome">${s.nome}</span>
                <span class="linha__meta">${s.bairroRegiao || s.endereco}</span>
            </div>
            <div class="linha__acoes" onclick="event.stopPropagation()">
                ${ehPendente 
                    ? `<button type="button" class="btn btn--primario btn-analisar">Analisar</button>` 
                    : `<span class="status status--APROVADO">Aprovada</span>`
                }
            </div>
        `;

        li.addEventListener('click', () => exibirDetalhesSugestao(s));
        if (ehPendente) {
            li.querySelector('.btn-analisar').addEventListener('click', () => abrirModalSugestao(s));
        }

        listaEl.appendChild(li);
    });
}

function filtrarSugestoes(termo) {
    const t = termo.toLowerCase().trim();
    const filtradas = sugestoesCache.filter(s => 
        (s.nome && s.nome.toLowerCase().includes(t)) || 
        (s.bairroRegiao && s.bairroRegiao.toLowerCase().includes(t)) ||
        (s.nomeSolicitante && s.nomeSolicitante.toLowerCase().includes(t))
    );
    renderizarSugestoes(filtradas);
}

function abrirModalSugestao(sugestao) {
    sugestaoSelecionadaId = sugestao.idSugestaoQuadra || sugestao.id;
    const modal = document.getElementById('modalSugestao');
    const conteudo = document.getElementById('detalheSugestaoConteudo');
    const imgFoto = document.getElementById('modalSugestaoFoto');

    const fotoUrl = (sugestao.imagens && sugestao.imagens.length > 0)
        ? (sugestao.imagens[0].urlMinio || sugestao.imagens[0])
        : (sugestao.fotos && sugestao.fotos.length > 0 ? (sugestao.fotos[0].urlMinio || sugestao.fotos[0]) : '');

    if (imgFoto) {
        imgFoto.src = fotoUrl || 'https://via.placeholder.com/500x200?text=Sem+Foto';
        imgFoto.style.display = 'block';
    }

    if (conteudo) {
        conteudo.innerHTML = `
            <div class="grid-detalhes" style="margin-top: 12px;">
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Nome</span>
                    <span class="card-detalhe-item__valor">${sugestao.nome}</span>
                </div>
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Solicitante</span>
                    <span class="card-detalhe-item__valor">${sugestao.nomeSolicitante || 'Anônimo'} (${sugestao.telefoneSolicitante || '-'})</span>
                </div>
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Endereço</span>
                    <span class="card-detalhe-item__valor">${sugestao.endereco}</span>
                </div>
            </div>
        `;
    }

    abrirModalDialog(modal);
}

async function handleAprovarSugestao() {
    if (!sugestaoSelecionadaId) return;

    try {
        await aprovarSugestao(sugestaoSelecionadaId);
        alert('Sugestão aprovada e convertida em quadra com sucesso!');
        fecharModal(document.getElementById('modalSugestao'));
        
        await carregarSugestoes();
        await carregarQuadras();
    } catch (err) {
        alert(`Erro ao aprovar sugestão: ${err.message}`);
    }
}

function exibirDetalhesSugestao(s) {
    const modal = document.getElementById('modalDetalheAdmin');
    const conteudo = document.getElementById('conteudoDetalheAdmin');
    const divMidia = document.getElementById('modalDetalheMidia');
    const imgFoto = document.getElementById('modalDetalheFoto');
    const tituloEl = document.getElementById('modalDetalheTitulo');

    if (tituloEl) tituloEl.textContent = `Sugestão: ${s.nome}`;

    const fotoUrl = (s.imagens && s.imagens.length > 0)
        ? (s.imagens[0].urlMinio || s.imagens[0])
        : (s.fotos && s.fotos.length > 0 ? (s.fotos[0].urlMinio || s.fotos[0]) : '');

    if (divMidia && imgFoto) {
        if (fotoUrl) {
            imgFoto.src = fotoUrl;
            imgFoto.style.display = 'block';
            divMidia.classList.remove('visualizacao-midia--fallback');
            modal?.classList.remove('dialog-sem-imagem');
        } else {
            imgFoto.style.display = 'none';
            divMidia.innerHTML = '<span style="font-size: 32px;">💡</span>';
            divMidia.classList.add('visualizacao-midia--fallback');
            modal?.classList.remove('dialog-sem-imagem');
        }
    }

    if (conteudo) {
        conteudo.innerHTML = `
            <div class="grid-detalhes">
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Status</span>
                    <span class="card-detalhe-item__valor"><span class="status status--${s.status}">${s.status}</span></span>
                </div>
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Nome</span>
                    <span class="card-detalhe-item__valor">${s.nome}</span>
                </div>
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Solicitante</span>
                    <span class="card-detalhe-item__valor">${s.nomeSolicitante || 'Anônimo'}</span>
                </div>
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Contato Solicitante</span>
                    <span class="card-detalhe-item__valor">${s.telefoneSolicitante || 'Não informado'}</span>
                </div>
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Endereço</span>
                    <span class="card-detalhe-item__valor">${s.endereco}</span>
                </div>
            </div>
        `;
    }

    abrirModalDialog(modal);
}

/* =========================================================
   GERENCIAMENTO DE PONTOS DE DOAÇÃO / COLETA
   ========================================================= */
async function carregarPontos() {
    const listaEl = document.getElementById('lista-pontos');
    const contEl = document.getElementById('cont-pontos');
    if (!listaEl) return;

    try {
        pontosCache = await listarPontosColetaAdmin();
        if (contEl) contEl.textContent = pontosCache.length;
        renderizarPontos(pontosCache);
    } catch (err) {
        listaEl.innerHTML = `<li class="vazio"><p style="color:var(--admin-danger);">Erro ao carregar pontos: ${err.message}</p></li>`;
    }
}

function renderizarPontos(lista) {
    const listaEl = document.getElementById('lista-pontos');
    if (!listaEl) return;
    listaEl.innerHTML = '';

    if (!lista || lista.length === 0) {
        listaEl.innerHTML = '<li class="vazio"><p>Nenhum ponto de doação cadastrado.</p></li>';
        return;
    }

    lista.forEach(p => {
        const idPonto = p.idPontoColeta || p.id;
        const li = document.createElement('li');
        li.className = 'linha';
        li.innerHTML = `
            <div style="width: 60px; height: 60px; border-radius: 10px; background: rgba(0,240,255,0.1); display: grid; place-items: center; font-size: 24px;">📍</div>
            <div class="linha__info">
                <span class="linha__nome">${p.nome}</span>
                <span class="linha__meta">${p.endereco}</span>
            </div>
            <div class="linha__acoes" onclick="event.stopPropagation()">
                <button type="button" class="btn btn--claro btn-editar-ponto">Editar</button>
                <button type="button" class="btn btn--claro btn-excluir-ponto" style="color:var(--admin-danger);">Excluir</button>
            </div>
        `;

        li.addEventListener('click', () => exibirDetalhesPonto(p));
        li.querySelector('.btn-editar-ponto').addEventListener('click', () => abrirModalPonto(p));
        li.querySelector('.btn-excluir-ponto').addEventListener('click', () => handleExcluirPonto(idPonto));

        listaEl.appendChild(li);
    });
}

function filtrarPontos(termo) {
    const t = termo.toLowerCase().trim();
    const filtrados = pontosCache.filter(p => 
        (p.nome && p.nome.toLowerCase().includes(t)) || 
        (p.endereco && p.endereco.toLowerCase().includes(t)) ||
        (p.responsavel && (p.responsavel.nome || p.responsavel.name || "").toLowerCase().includes(t))
    );
    renderizarPontos(filtrados);
}

function abrirModalPonto(ponto = null) {
    const modal = document.getElementById('modalPonto');
    if (!modal) return;

    document.getElementById('pId').value = ponto ? (ponto.idPontoColeta || ponto.id) : '';
    document.getElementById('pNome').value = ponto ? ponto.nome : '';
    document.getElementById('pEndereco').value = ponto ? ponto.endereco : '';
    document.getElementById('pTelefone').value = ponto ? (ponto.telefone || '') : '';
    document.getElementById('pHorario').value = ponto ? (ponto.horarioFuncionamento || '') : '';

    const responsavelId = ponto?.responsavel?.idUsuario || null;
    popularDropdownResponsavel(responsavelId);

    const titulo = document.getElementById('modalPontoTitulo');
    if (titulo) titulo.textContent = ponto ? 'Editar ponto de doação' : 'Novo ponto de doação';

    abrirModalDialog(modal);
}

async function handleSalvarPonto(e) {
    e.preventDefault();
    const id = document.getElementById('pId').value;
    const modal = document.getElementById('modalPonto');

    const dadosPonto = {
        nome: document.getElementById('pNome').value,
        endereco: document.getElementById('pEndereco').value,
        responsavelId: document.getElementById('pResponsavel').value || null,
        telefone: document.getElementById('pTelefone').value,
        horarioFuncionamento: document.getElementById('pHorario').value,
        ativo: true
    };

    try {
        const formData = new FormData();
        formData.append('dados', new Blob([JSON.stringify(dadosPonto)], { type: 'application/json' }));

        const inputFotos = document.getElementById('pFotos');
        if (inputFotos && inputFotos.files) {
            for (let i = 0; i < inputFotos.files.length; i++) {
                formData.append('fotos', inputFotos.files[i]);
            }
        }

        if (id) {
            await atualizarPontoColeta(id, formData);
        } else {
            await cadastrarPontoColeta(formData);
        }

        fecharModal(modal);
        await carregarPontos();
    } catch (err) {
        alert(`Erro ao salvar ponto: ${err.message}`);
    }
}

async function handleExcluirPonto(id) {
    if (confirm('Deseja realmente remover este ponto de doação?')) {
        try {
            await deletarPontoColeta(id);
            await carregarPontos();
        } catch (err) {
            alert(`Erro ao remover ponto: ${err.message}`);
        }
    }
}

function exibirDetalhesPonto(p) {
    const modal = document.getElementById('modalDetalheAdmin');
    const conteudo = document.getElementById('conteudoDetalheAdmin');
    const divMidia = document.getElementById('modalDetalheMidia');
    const imgFoto = document.getElementById('modalDetalheFoto');
    const tituloEl = document.getElementById('modalDetalheTitulo');
    
    if (tituloEl) tituloEl.textContent = `Ponto: ${p.nome}`;

    const fotoUrl = (p.fotos && p.fotos.length > 0) ? p.fotos[0] : '';

    if (divMidia && imgFoto) {
        if (fotoUrl) {
            imgFoto.src = fotoUrl;
            imgFoto.style.display = 'block';
            divMidia.classList.remove('visualizacao-midia--fallback');
            modal?.classList.remove('dialog-sem-imagem');
        } else {
            imgFoto.style.display = 'none';
            divMidia.innerHTML = '<span style="font-size: 32px;">📍</span>';
            divMidia.classList.add('visualizacao-midia--fallback');
            modal?.classList.remove('dialog-sem-imagem');
        }
    }

    if (conteudo) {
        conteudo.innerHTML = `
            <div class="grid-detalhes">
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Nome do Ponto</span>
                    <span class="card-detalhe-item__valor">${p.nome}</span>
                </div>
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Endereço</span>
                    <span class="card-detalhe-item__valor">${p.endereco}</span>
                </div>
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Responsável</span>
                    <span class="card-detalhe-item__valor">${p.responsavel ? (p.responsavel.nome || p.responsavel.name) : 'Não informado'}</span>
                </div>
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">E-mail do Responsável</span>
                    <span class="card-detalhe-item__valor">${p.responsavel ? p.responsavel.email : '-'}</span>
                </div>
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Telefone</span>
                    <span class="card-detalhe-item__valor">${p.telefone || 'Não informado'}</span>
                </div>
                <div class="card-detalhe-item">
                    <span class="card-detalhe-item__rotulo">Horário</span>
                    <span class="card-detalhe-item__valor">${p.horarioFuncionamento || 'Não informado'}</span>
                </div>
            </div>
        `;
    }

    abrirModalDialog(modal);
}

async function popularDropdownResponsavel(idSelecionado = null) {
    const selectEl = document.getElementById('pResponsavel');
    if (!selectEl) return;

    try {
        const usuarios = await listarResponsaveisDisponiveis();
        
        selectEl.innerHTML = '<option value="">Selecione um responsável...</option>';
        usuarios.forEach(user => {
            const opt = document.createElement('option');
            opt.value = user.idUsuario;
            const nomeExibicao = user.nome || user.name || "Sem Nome";
            opt.textContent = `${nomeExibicao} (${user.email})`;
            if (idSelecionado && user.idUsuario === idSelecionado) {
                opt.selected = true;
            }
            selectEl.appendChild(opt);
        });
    } catch (err) {
        console.error("Erro ao popular responsáveis:", err);
    }
}