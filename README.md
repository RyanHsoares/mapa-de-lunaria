# Mapa de Lunaria

Um mapa 3D com cara de pixel art de Lunaria, uma cidade litorânea fictícia dos anos 1920, com clima de horror noir.

A cidade fica numa enseada cercada por mata e colinas: um farol no penhasco, o píer e o porto, um sanatório na ponta oposta da baía, o centro com praça, prefeitura, hotel, bar, jornal e cinema, a igreja de São Judas e o adro no pé das colinas, a estação de trem e uma rádio escondida no fundo da mata.

## Como abrir

- **No navegador:** pelo GitHub Pages deste repositório.
- **No computador:** baixe o repositório e abra o `index.html`. Precisa de internet, porque o Three.js vem de uma CDN.

- **No celular Android:** baixe o `Mapa-de-Lunaria.apk` na página Releases do repositório. O app abre em tela cheia e funciona sem internet. Detalhes em [app/LEIA-ME.md](app/LEIA-ME.md).

Funciona no celular e no computador.

## O que dá para fazer

- **Explorar a cidade:** arrastar, girar e inclinar a câmera até o horizonte, aproximar e afastar.
- **Tocar nos lugares:** cada lugar abre um cartão com uma descrição e um comentário do Locutor da rádio Sussurros na Escuridão.
- **Dia e noite:** o céu segue o horário do aparelho. No menu ☾ dá para escolher a hora ou passar o dia depressa.
- **Fases da lua:** a lua segue a fase real e muda a cidade à noite. O menu deixa escolher qualquer uma das oito fases.
- **Tempo do dia:** limpo, chuva ou tempestade, sorteado pela data, ou escolhido no menu.
- **Movimento:** trens que param na estação, barcos de pesca e veleiros no mar, carros e pessoas pelas ruas.
- **Som:** sons da cidade opcionais no botão ♪, desligados por padrão.
- **Tamanho do pixel:** ajustável no botão Pixel.

Lunaria também guarda alguns segredos. Fica para quem explorar.

## Tecnologias

- JavaScript puro, sem etapa de build
- [Three.js](https://threejs.org/) r128
- Sons gerados no próprio código
- App Android: WebView nativo em Java, compilado pelo GitHub Actions

## Estrutura

```
index.html      página e menus
css/style.css   visual da interface
js/lua.js       fase da lua
js/lugares.js   textos dos lugares
js/mundo.js     traçado da cidade
js/geo.js       relevo e terreno
js/modelos.js   modelos 3D dos prédios, trens e barcos
js/cena3d.js    cena, câmera, céu, mar e animações
app/            app Android
```
