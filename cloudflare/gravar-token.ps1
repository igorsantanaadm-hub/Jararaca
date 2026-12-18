# Grava no Worker o token do Telegram que estiver COPIADO (área de transferência) e religa o webhook.
# Uso: copie o token do bot do Jararaca e dê dois cliques em "gravar-token.cmd". O token não aparece na tela.
Set-Location $PSScriptRoot
$t = ((Get-Clipboard) -join '').Trim()
if ($t -notmatch '^\d+:[A-Za-z0-9_-]{30,}$') {
  Write-Host ''
  Write-Host 'O que esta copiado nao parece um token do Telegram (formato 123456789:AAH...).' -ForegroundColor Red
  Write-Host 'Copie o token do bot do Jararaca no @BotFather e abra este arquivo de novo.' -ForegroundColor Red
  exit 1
}
Write-Host 'Gravando o token no Worker...' -ForegroundColor Cyan
$t | npx --yes wrangler secret put TELEGRAM_TOKEN
if ($LASTEXITCODE -ne 0) { Write-Host 'Nao consegui gravar. Mostre esta janela ao Claude.' -ForegroundColor Red; exit 1 }
$chave = 'C:\Users\Igor Santana\Documents\jararaca-ROBO_SECRET.txt'
if (Test-Path $chave) {
  Write-Host 'Religando o webhook (vai abrir o navegador)...' -ForegroundColor Cyan
  $url = (Get-Content (Join-Path $PSScriptRoot 'endereco.txt') -Raw).Trim().TrimEnd('/')   # endereço atual do Worker
  Start-Process ($url + '/instalar?chave=' + (Get-Content $chave -Raw).Trim())
} else {
  Write-Host ('Token gravado, mas nao achei ' + $chave + ' para religar o webhook.') -ForegroundColor Yellow
}
Write-Host ''
Write-Host 'Pronto. Confira no navegador a linha "Bot:".' -ForegroundColor Green
