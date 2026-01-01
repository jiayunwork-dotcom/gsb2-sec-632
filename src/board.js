import { ticket } from './ticket.js'

document.querySelector('#banner').textContent = import.meta.env.VITE_BANNER
document.querySelector('#pass').textContent = ticket(import.meta.env.VITE_PASS, 1)
document.querySelector('#route').onclick = async () => {
  const { directions } = await import('./guide.js')
  document.querySelector('#guide').textContent = directions()
}
