// Textos dos lugares. "boato" é o comentário d'O Locutor, da rádio Sussurros na Escuridão.
(function (G) {
  'use strict';
  const LUGARES = {
    farol: {
      nome: 'Farol da Ponta',
      desc: 'No alto da colina, na ponta oeste da enseada. Não tem faroleiro há muitos anos, e a luz continua girando toda noite.',
      boato: 'Já me perguntaram quem acende o farol. Eu respondo sempre a mesma coisa: pergunte de dia.'
    },
    casaFarol: {
      nome: 'Casa do faroleiro',
      desc: 'A casinha ao lado do farol. Janelas escuras, porta trancada e um varal sem roupa.',
      boato: 'Ninguém mora ali. O varal balança mesmo assim.'
    },
    mansao: {
      nome: 'A mansão',
      desc: 'Casa grande de pedra entre o farol e a praia, fechada por muito tempo. Há pouco, uma nova moradora chegou e acendeu as luzes do segundo andar.',
      boato: 'Seja bem-vinda, vizinha. Em Lunaria a gente cumprimenta. Perguntar, a gente deixa para depois.'
    },
    praia: {
      nome: 'Praia da Enseada',
      desc: 'Areia clara na curva da enseada, com pedras escuras aqui e ali. A faixa de areia cresce e encolhe com a maré.',
      boato: 'Se a maré levar alguma coisa sua, deixe ir. Correr atrás da maré nunca deu certo para ninguém.'
    },
    pier: {
      nome: 'O píer',
      desc: 'Píer de madeira onde os pescadores amarram os barcos no fim da tarde. As tábuas rangem mesmo quando não tem ninguém em cima.',
      boato: 'Pescador de Lunaria não conta história de pescador. Conta o peixe, guarda a rede e vai para casa.'
    },
    porto: {
      nome: 'O porto',
      desc: 'Cais de carga em obras. Guindastes novos, estacas recém-cravadas na água e uma doca que cresce um pouco a cada mês.',
      boato: 'A prefeitura chama de progresso. Os operários chamam de hora extra. O cais não chama de nada.'
    },
    sanatorio: {
      nome: 'Sanatório-prisão',
      desc: 'Na ponta leste da enseada, um prédio só serve de sanatório e de prisão. A prefeitura não tinha verba para construir os dois separados.',
      boato: 'Lá dentro, nem sempre se sabe quem está doente e quem está preso. Aqui fora, às vezes, também não.'
    },
    praca: {
      nome: 'Praça Central',
      desc: 'O coração da cidade: coreto, bancos, postes a gás e o ponto do ônibus das seis.',
      boato: 'O ônibus das seis nunca atrasa. Quem perde costuma jurar que nem viu ele passar.'
    },
    prefeitura: {
      nome: 'Prefeitura',
      desc: 'Prédio de colunas brancas de frente para a praça, com um relógio na torre. O relógio anda certo, o que já é mais do que se diz do resto.',
      boato: 'As contas da prefeitura são como a maré. Sobem, descem e ninguém consegue explicar direito.'
    },
    hotel: {
      nome: 'Hotel Maresia',
      desc: 'Doze quartos, um elevador que range e um livro de hóspedes com mais entradas do que saídas.',
      boato: 'Se o recepcionista perguntar quanto tempo você vai ficar, pense bem antes de responder.'
    },
    bar: {
      nome: 'Bar Âncora',
      desc: 'Balcão de madeira escura, café forte e um rádio ligado no canto a noite inteira.',
      boato: 'No Âncora todo mundo escuta a rádio. Admitir que escuta já é outra história.'
    },
    servos: {
      nome: 'Servos da Lua',
      desc: 'Um círculo de vultos encapuzados em volta de uma fogueira, no meio da mata, em noite de lua cheia. De manhã não sobra nem a cinza.',
      boato: 'Se vir fogo na mata em noite de lua cheia, ouvinte, faça como todo mundo em Lunaria: feche a janela e não comente com ninguém.'
    },
    jornal: {
      nome: 'A Gazeta de Lunaria',
      desc: 'Redação de jornal com uma prensa velha e janelas acesas até tarde. Metade da edição é de anúncios.',
      boato: 'A Gazeta publica tudo o que acontece na cidade. O resto, ela deixa para mim.'
    },
    cinema: {
      nome: 'Cine Odeon',
      desc: 'Filmes mudos com pianista ao vivo e um letreiro de lâmpadas na fachada. A última sessão termina antes do sino das nove.',
      boato: 'A sessão da meia-noite foi cancelada há anos. Ninguém lembra por quê, e ninguém pede para voltar.'
    },
    comercio: {
      nome: 'Rua do Comércio',
      desc: 'Armazém, barbearia, alfaiataria e farmácia, lado a lado. Tudo fecha as portas antes de escurecer de vez.',
      boato: 'Portas fechadas depois das nove. Não está escrito em lugar nenhum. Nem precisa.'
    },
    igreja: {
      nome: 'Igreja de São Judas',
      desc: 'Igreja de pedra junto à rua que sai da cidade, já no pé das colinas, com o cemitério encostado na parede. A torre guarda o sino das nove.',
      boato: 'O sino das nove toca todo dia. Quem ainda está na rua quando ele termina apressa o passo, e faz bem.'
    },
    adro: {
      nome: 'O adro',
      desc: 'O cemitério colado na igreja, atrás de um portão de ferro. O coveiro mora ali mesmo, numa cabana pequena junto ao muro.',
      boato: 'O coveiro conhece todo mundo em Lunaria. Os que estão aqui em cima e os que já desceram.'
    },
    cabana: {
      nome: 'Cabana do coveiro',
      desc: 'Uma cabana de tábuas no canto do adro, com um lampião aceso na porta.',
      boato: 'Se o coveiro acenar para você, acene de volta. Se ele não acenar, melhor ainda.'
    },
    posto: {
      nome: 'Antigo posto de saúde',
      desc: 'Um posto de saúde pequeno perto do adro. Na porta, a placa ainda diz Dr. Elias Voss.',
      boato: 'Dizem que o doutor atende a qualquer hora. Dizem também que o melhor é não precisar.'
    },
    estacao: {
      nome: 'Estação de trem',
      desc: 'Estação pequena no pé das colinas. O trem passa quase sempre com carga e quase nunca com passageiros.',
      boato: 'O guichê vende bilhetes de ida. Pouca gente compra. Quem é daqui sabe por quê.'
    },
    ferrovia: {
      nome: 'A ferrovia',
      desc: 'Os trilhos saem de um túnel num morro, atravessam as colinas atrás da cidade e entram em outro túnel do lado oposto. Por eles passam sobretudo vagões de carga.',
      boato: 'O trem nunca para muito tempo em Lunaria. Parece que tem pressa de ir embora.'
    },
    radio: {
      nome: 'Sussurros na Escuridão',
      desc: 'A rádio da cidade: uma casinha quadrada de tábuas no alto de um morro, no fundo da mata, longe de tudo. Tem um pequeno estúdio, uma antena improvisada e uma luz vermelha piscando. Nas noites calmas, os sinos de São Judas entram no ar junto com a voz do Locutor.',
      boato: 'Se você está ouvindo, a rádio está no ar. Se não está, eu continuo falando do mesmo jeito.'
    },
    estradaColinas: {
      nome: 'Estrada das Colinas',
      desc: 'Estrada asfaltada que corre pelas colinas, bem atrás da cidade, cheia de curvas, subindo e descendo com os morros pelo meio da mata, sem um poste sequer. É por ela que se chega e se sai de Lunaria. Num trecho, cruza a ferrovia.',
      boato: 'Quem pega a estrada das colinas à noite vai devagar nas curvas. E não é por causa da estrada.'
    },
    floresta: {
      nome: 'A mata',
      desc: 'Mata fechada em volta da cidade, por todos os lados que não dão para o mar.',
      boato: 'Se alguém chamar seu nome completo lá de dentro da mata, não responda.'
    },
    estrada: {
      nome: 'Rua da saída',
      desc: 'A rua que sai da cidade, passa pela igreja e sobe até a Estrada das Colinas. É o único caminho para fora de Lunaria.',
      boato: 'Estrada boa, bem cuidada, sem buraco nenhum. Pena que quase ninguém usa.'
    },
    colinas: {
      nome: 'As colinas',
      desc: 'Morros de capim e pedra ao sul da cidade, cortados pela ferrovia.',
      boato: 'Do alto das colinas dá para ver a cidade inteira. A cidade também dá um jeito de ver você.'
    },
    mar: {
      nome: 'O mar',
      desc: 'Mar aberto além da enseada, escuro e quase sempre calmo.',
      boato: 'O mar está calmo hoje. Ele sempre diz isso.'
    },
    casas: {
      nome: 'Casa de moradores',
      desc: 'Uma casa como tantas em Lunaria: cortinas fechadas e uma luz acesa na cozinha.',
      boatos: [
        'Os vizinhos daqui cumprimentam todo mundo. E reparam em quem não cumprimenta de volta.',
        'Se baterem na porta depois das nove, espere baterem de novo. Se não baterem, melhor.',
        'Em Lunaria ninguém tranca a porta. Ninguém precisa abrir também.',
        'A casa está à venda há anos. O dono não quer vender. A placa também não quer sair.',
        'Toda casa daqui tem um rádio. Algumas têm dois, para garantir.'
      ]
    },
    rua: {
      nome: 'Ruas de Lunaria',
      desc: 'Calçamento de pedra, postes a gás e carros que passam devagar.',
      boato: 'Depois do sino das nove, as ruas ficam mais largas. É impressionante o espaço que sobra.'
    }
  };

  const LUA = {
    nova: 'Lua nova. Hoje, só o farol olha para o mar.',
    crescente: 'A lua está crescendo, e as ruas vão ficando mais vazias a cada noite. Ninguém comenta, mas todo mundo repara.',
    cheia: 'Lua cheia. Portas fechadas, janelas apagadas e o nevoeiro entrando pela enseada. Boa noite, Lunaria.',
    minguante: 'A lua já está indo embora. Aos poucos, a cidade volta a sair de casa.'
  };

  G.LUGARES = LUGARES;
  G.LUA_TEXTOS = LUA;
  if (typeof module !== 'undefined') module.exports = { LUGARES, LUA };
})(typeof window !== 'undefined' ? window : globalThis);
