// useState: guarda valores que, quando mudam, fazem o componente ser desenhado de novo na tela.
// useEffect: executa um "efeito colateral" (algo fora do React, como salvar no navegador) sempre que um valor muda.
// useRef: guarda uma referência a um elemento da tela (aqui, para rolar até o formulário e focar o campo nome).
import { useState, useEffect, useRef } from 'react'
import './App.css'

// Chave usada para salvar os atendimentos no localStorage (armazenamento do próprio navegador).
// Enquanto ainda não temos backend, é assim que os dados sobrevivem quando a página é fechada.
const CHAVE_STORAGE = 'agendaap:atendimentos'

// Quanto tempo dura um atendimento. Usamos isso para impedir que dois atendimentos se sobreponham.
const DURACAO_ATENDIMENTO_MIN = 60

const SERVICOS = ['Tarot', 'Baralho cigano', 'Consulta', 'Mesa radiônica']

// ---------- Funções auxiliares (não dependem do React, por isso ficam fora do componente) ----------

// Lê os atendimentos salvos. Se não houver nada (ou o dado estiver corrompido), começa com a agenda vazia.
function carregarAtendimentos() {
  try {
    const salvo = localStorage.getItem(CHAVE_STORAGE)
    return salvo ? JSON.parse(salvo) : []
  } catch {
    return []
  }
}

// Junta "2026-12-11" + "14:00" em um objeto Date no horário local.
function paraData(data, horario) {
  return new Date(`${data}T${horario}`)
}

// Data de hoje no formato "AAAA-MM-DD" (o mesmo formato do <input type="date">).
// Não usamos toISOString() porque ele converte para UTC e pode devolver o dia errado à noite.
function hojeISO() {
  const agora = new Date()
  const mes = String(agora.getMonth() + 1).padStart(2, '0')
  const dia = String(agora.getDate()).padStart(2, '0')
  return `${agora.getFullYear()}-${mes}-${dia}`
}

function formatarData(data) {
  return paraData(data, '00:00').toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  })
}

// Texto amigável de quanto falta: "em 25 min", "em 3 h", "em 2 dias".
function tempoRestante(dataHora, agora) {
  const minutos = Math.round((dataHora - agora) / 60000)
  if (minutos <= 0) return 'agora'
  if (minutos < 60) return `em ${minutos} min`
  const horas = Math.round(minutos / 60)
  if (horas < 24) return `em ${horas} h`
  const dias = Math.round(horas / 24)
  return `em ${dias} ${dias === 1 ? 'dia' : 'dias'}`
}

const FORMULARIO_VAZIO = { nome: '', telefone: '', data: hojeISO(), horario: '', servico: SERVICOS[0], observacao: '' }

function App() {
  // A função passada ao useState só roda na primeira renderização (inicialização "preguiçosa").
  const [atendimentos, setAtendimentos] = useState(carregarAtendimentos)

  // Um único objeto para o formulário, em vez de um useState por campo.
  const [formulario, setFormulario] = useState(FORMULARIO_VAZIO)
  const [erro, setErro] = useState('')
  const [mostrarHistorico, setMostrarHistorico] = useState(false)

  // No celular o formulário fica recolhido e é aberto pelo botão flutuante (no desktop ele sempre aparece, via CSS).
  const [mostrarFormulario, setMostrarFormulario] = useState(false)
  const cartaoFormularioRef = useRef(null)
  const campoNomeRef = useRef(null)

  useEffect(() => {
    if (mostrarFormulario) {
      cartaoFormularioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      campoNomeRef.current?.focus({ preventScroll: true })
    }
  }, [mostrarFormulario])

  // "agora" é atualizado a cada minuto para que o lembrete ("em 15 min") fique sempre correto.
  const [agora, setAgora] = useState(() => new Date())

  useEffect(() => {
    const intervalo = setInterval(() => setAgora(new Date()), 60000)
    return () => clearInterval(intervalo) // limpeza: para o timer se o componente sair da tela
  }, [])

  // Sempre que a lista de atendimentos mudar, salvamos no navegador.
  useEffect(() => {
    localStorage.setItem(CHAVE_STORAGE, JSON.stringify(atendimentos))
  }, [atendimentos])

  // Atualiza um campo do formulário usando o atributo "name" do input.
  function atualizarCampo(evento) {
    const { name, value } = evento.target
    setFormulario({ ...formulario, [name]: value })
    setErro('')
  }

  // Procura um atendimento ativo que se sobreponha ao novo horário.
  function encontrarConflito(data, horario) {
    const inicioNovo = paraData(data, horario)
    const duracaoMs = DURACAO_ATENDIMENTO_MIN * 60000

    return atendimentos.find((atendimento) => {
      if (atendimento.status !== 'agendado') return false
      const inicioExistente = paraData(atendimento.data, atendimento.horario)
      // Dois intervalos se sobrepõem se a diferença entre os inícios for menor que a duração.
      return Math.abs(inicioNovo - inicioExistente) < duracaoMs
    })
  }

  function cadastrarAtendimento(evento) {
    evento.preventDefault()

    const nome = formulario.nome.trim()
    if (!nome || !formulario.data || !formulario.horario) {
      setErro('Preencha nome, data e horário.')
      return
    }

    if (paraData(formulario.data, formulario.horario) < new Date()) {
      setErro('Esse horário já passou. Escolha um horário futuro.')
      return
    }

    // Esta verificação tem que vir ANTES de adicionar o atendimento, senão o conflito já teria acontecido.
    const conflito = encontrarConflito(formulario.data, formulario.horario)
    if (conflito) {
      setErro(`Conflito: ${conflito.nome} já está marcado(a) às ${conflito.horario} nesse dia.`)
      return
    }

    const novoAtendimento = {
      id: crypto.randomUUID(),
      ...formulario,
      nome,
      status: 'agendado', // agendado | realizado | cancelado
    }

    setAtendimentos([...atendimentos, novoAtendimento])
    // Mantém a data escolhida, pois é comum marcar vários atendimentos no mesmo dia.
    setFormulario({ ...FORMULARIO_VAZIO, data: formulario.data })
    setMostrarFormulario(false)
  }

  function alterarStatus(id, status) {
    setAtendimentos(atendimentos.map((a) => (a.id === id ? { ...a, status } : a)))
  }

  function excluirAtendimento(id) {
    if (confirm('Excluir este atendimento definitivamente?')) {
      setAtendimentos(atendimentos.filter((a) => a.id !== id))
    }
  }

  // ---------- Dados derivados: calculados a partir do estado, não precisam de useState próprio ----------

  const ordenados = [...atendimentos].sort(
    (a, b) => paraData(a.data, a.horario) - paraData(b.data, b.horario)
  )

  // Um atendimento continua em "próximos" até terminar (início + duração).
  const proximos = ordenados.filter(
    (a) =>
      a.status === 'agendado' &&
      paraData(a.data, a.horario).getTime() + DURACAO_ATENDIMENTO_MIN * 60000 > agora.getTime()
  )
  const historico = ordenados.filter((a) => !proximos.includes(a)).reverse()

  const proximo = proximos[0]

  // Agrupa os próximos atendimentos por dia: { "2026-12-11": [...], "2026-12-12": [...] }
  const proximosPorDia = proximos.reduce((grupos, atendimento) => {
    grupos[atendimento.data] = grupos[atendimento.data] || []
    grupos[atendimento.data].push(atendimento)
    return grupos
  }, {})

  const hoje = hojeISO()
  const totalHoje = proximos.filter((a) => a.data === hoje).length

  return (
    <div className="app">
      <header className="topo">
        <p className="marca">Agendaap</p>
        <p className="data-hoje">{formatarData(hoje)}</p>
      </header>

      <main className="conteudo">
        <section className="boas-vindas">
          <h1>Olá!</h1>
          <p>
            {totalHoje === 0
              ? 'Nenhum atendimento restante para hoje.'
              : `Você tem ${totalHoje} atendimento${totalHoje > 1 ? 's' : ''} restante${totalHoje > 1 ? 's' : ''} hoje.`}
          </p>
        </section>


        {/* Lembrete do próximo atendimento: resolve o problema de esquecer horários */}
        {proximo && (
          <section className="lembrete" aria-live="polite">
            <p className="lembrete-titulo">Próximo atendimento {tempoRestante(paraData(proximo.data, proximo.horario), agora)}</p>
            <p className="lembrete-info">
              <strong>{proximo.nome}</strong> · {proximo.servico} · {proximo.horario}
              {proximo.data !== hoje && ` · ${formatarData(proximo.data)}`}
            </p>
          </section>
        )}

        <div className="colunas">
          <section
            ref={cartaoFormularioRef}
            id="novo-atendimento"
            className={`cartao cartao-formulario ${mostrarFormulario ? 'aberto' : ''}`}
            aria-labelledby="titulo-formulario"
          >
            <div className="cartao-topo">
              <h2 id="titulo-formulario">Novo atendimento</h2>
              <button type="button" className="botao-fechar" onClick={() => setMostrarFormulario(false)}>
                Fechar
              </button>
            </div>

            <form onSubmit={cadastrarAtendimento} className="formulario">
              <label className="campo">
                Nome do cliente
                <input ref={campoNomeRef} name="nome" type="text" autoComplete="name" autoCapitalize="words" value={formulario.nome} onChange={atualizarCampo} required />
              </label>

              <label className="campo">
                <span>Telefone <span className="opcional">(opcional)</span></span>
                <input name="telefone" type="tel" inputMode="tel" autoComplete="tel" placeholder="(11) 99999-9999" value={formulario.telefone} onChange={atualizarCampo} />
              </label>

              <div className="linha">
                <label className="campo">
                  Data
                  <input name="data" type="date" min={hoje} value={formulario.data} onChange={atualizarCampo} required />
                </label>
                <label className="campo">
                  Horário
                  <input name="horario" type="time" value={formulario.horario} onChange={atualizarCampo} required />
                </label>
              </div>

              <label className="campo">
                Serviço
                <select name="servico" value={formulario.servico} onChange={atualizarCampo}>
                  {SERVICOS.map((servico) => (
                    <option key={servico}>{servico}</option>
                  ))}
                </select>
              </label>

              <label className="campo">
                <span>Observação <span className="opcional">(opcional)</span></span>
                <textarea name="observacao" rows="3" value={formulario.observacao} onChange={atualizarCampo} />
              </label>

              {erro && <p className="erro" role="alert">{erro}</p>}

              <button type="submit" className="botao-principal">Cadastrar</button>
            </form>
          </section>

          <section className="cartao" aria-labelledby="titulo-proximos">
            <div className="cartao-topo">
              <h2 id="titulo-proximos">Próximos atendimentos</h2>
            </div>

            {proximos.length === 0 && (
              <p className="vazio">Nenhum atendimento agendado. Toque em “Novo atendimento” para começar.</p>
            )}

            {/* Object.entries transforma o objeto agrupado em uma lista de [data, atendimentosDoDia] */}
            {Object.entries(proximosPorDia).map(([data, doDia]) => (
              <div key={data} className="dia">
                <h3>{data === hoje ? 'Hoje' : formatarData(data)}</h3>

                <ul className="lista">
                {/* a key precisa ser única e estável para o React identificar cada item da lista */}
                {doDia.map((atendimento) => (
                  <li key={atendimento.id} className="atendimento">
                    <time className="hora" dateTime={`${atendimento.data}T${atendimento.horario}`}>{atendimento.horario}</time>
                    <div className="detalhes">
                      <p className="nome">{atendimento.nome}</p>
                      <p className="servico">
                        {atendimento.servico}
                        {/* Link tel: permite ligar com um toque no celular */}
                        {atendimento.telefone && (
                          <>
                            {' · '}
                            <a className="telefone" href={`tel:${atendimento.telefone.replace(/[^\d+]/g, '')}`}>
                              {atendimento.telefone}
                            </a>
                          </>
                        )}
                      </p>
                      {atendimento.observacao && <p className="observacao">{atendimento.observacao}</p>}
                    </div>
                    <div className="acoes">
                      <button
                        className="botao-sucesso"
                        onClick={() => alterarStatus(atendimento.id, 'realizado')}
                        aria-label={`Marcar atendimento de ${atendimento.nome} como realizado`}
                      >
                        Realizado
                      </button>
                      <button
                        className="botao-perigo"
                        onClick={() => alterarStatus(atendimento.id, 'cancelado')}
                        aria-label={`Cancelar atendimento de ${atendimento.nome}`}
                      >
                        Cancelar
                      </button>
                    </div>
                  </li>
                ))}
                </ul>
              </div>
            ))}

            {historico.length > 0 && (
              <div className="historico">
                <button
                  className="link"
                  onClick={() => setMostrarHistorico(!mostrarHistorico)}
                  aria-expanded={mostrarHistorico}
                  aria-controls="lista-historico"
                >
                  {mostrarHistorico ? 'Ocultar' : 'Ver'} histórico ({historico.length})
                </button>

                {mostrarHistorico && (
                  <ul id="lista-historico" className="lista">
                  {historico.map((atendimento) => (
                    <li key={atendimento.id} className={`atendimento ${atendimento.status}`}>
                      <time className="hora" dateTime={`${atendimento.data}T${atendimento.horario}`}>{atendimento.horario}</time>
                      <div className="detalhes">
                        <p className="nome">{atendimento.nome}</p>
                        <p className="servico">
                          {formatarData(atendimento.data)} · {atendimento.servico} ·{' '}
                          <span className={`status status-${atendimento.status}`}>{atendimento.status === 'agendado' ? 'não marcado' : atendimento.status}</span>
                        </p>
                      </div>
                      <div className="acoes">
                        {atendimento.status !== 'agendado' && (
                          <button
                            onClick={() => alterarStatus(atendimento.id, 'agendado')}
                            aria-label={`Reabrir atendimento de ${atendimento.nome}`}
                          >
                            Reabrir
                          </button>
                        )}
                        <button
                          className="botao-perigo"
                          onClick={() => excluirAtendimento(atendimento.id)}
                          aria-label={`Excluir atendimento de ${atendimento.nome}`}
                        >
                          Excluir
                        </button>
                      </div>
                    </li>
                  ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Botão flutuante na parte de baixo da tela, ao alcance do polegar (some no desktop via CSS) */}
      {!mostrarFormulario && (
        <button
          type="button"
          className="fab"
          onClick={() => setMostrarFormulario(true)}
          aria-controls="novo-atendimento"
          aria-expanded={mostrarFormulario}
        >
          + Novo atendimento
        </button>
      )}
    </div>
  )
}

export default App
