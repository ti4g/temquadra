import { httpClient } from '../core/api-client.js';

export async function listarUsuarios() {
    return httpClient('/usuarios');
}

export async function buscarUsuarioPorId(id) {
    return httpClient(`/usuarios/${id}`);
}

export async function listarResponsaveisDisponiveis() {
    return httpClient('/usuarios/responsaveis-disponiveis');
}

export async function criarUsuario(dados) {
    return httpClient('/usuarios', {
        method: 'POST',
        body: JSON.stringify(dados)
    });
}

export async function atualizarUsuario(id, dados) {
    return httpClient(`/usuarios/${id}`, {
        method: 'PUT',
        body: JSON.stringify(dados)
    });
}

export async function deletarUsuario(id) {
    return httpClient(`/usuarios/${id}`, {
        method: 'DELETE'
    });
}