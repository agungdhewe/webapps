/**
 * Mencegah navigasi tombol back browser.
 */
function preventBackNavigation() {
	try {
		const urlLengkap = window.location.pathname + window.location.search
		history.pushState(null, null, urlLengkap)
		window.addEventListener('popstate', () => {
			history.pushState(null, null, urlLengkap)
		}, false)
	} catch (error) {
		console.error(error)
	}
}

/**
 * Mencegah navigasi URL `javascript:` agar tidak melanggar Content Security Policy.
 */
function registerJavascriptUrlGuard() {
	try {
		document.addEventListener('click', (evt) => {
			try {
				const anchor = evt.target.closest('a[href^="javascript:"]')
				if (anchor) {
					evt.preventDefault()
				}
			} catch (error) {
				console.error(error)
			}
		})
	} catch (error) {
		console.error(error)
	}
}

/**
 * Menghapus indikator loading dan menampilkan elemen utama aplikasi.
 */
function removeLoadingIndicator() {
	try {
		const mainapp = document.getElementById('mainapp')
		const pagemask = document.getElementById('loadingindicator')
		mainapp.classList.remove('hidden')
		setTimeout(() => {
			pagemask.style.opacity = 0
			pagemask.style.visibility = 'hidden'
			setTimeout(() => {
				pagemask.parentNode.removeChild(pagemask)
			}, 500)
		}, 50)
	} catch (error) {
		console.error(error)
	}
}

/**
 * Menjalankan fungsi prerender modul jika tersedia.
 * @param {string} moduleName - Nama modul.
 * @param {boolean} prerenderExists - Status ketersediaan file prerender.
 */
async function preRender(moduleName, prerenderExists) {
	try {
		if (!prerenderExists) {
			return
		}
		const prerenderer = await import(`/public/modules/${moduleName}/${moduleName}-prerender.mjs`)
		await prerenderer.prerender()
	} catch (error) {
		console.error(error)
	}
}

/**
 * Menginisialisasi dan menjalankan modul aplikasi.
 */
async function start() {
	try {
		const scriptEl = document.getElementById('module-start-script')
		const dataset = scriptEl ? scriptEl.dataset : {}
		const moduleName = dataset.moduleName || ''
		const mjsFileName = dataset.mjsFile || ''
		const mjsExists = dataset.mjsExists === 'true'
		const prerenderExists = dataset.prerenderExists === 'true'

		if (!mjsExists) {
			console.warn(`empty module: './public/modules/${moduleName}/${mjsFileName}' not found!`)
			removeLoadingIndicator()
			return
		}

		window.addEventListener('load', async () => {
			try {
				await preRender(moduleName, prerenderExists)

				const Application = await import(`/public/modules/${moduleName}/${mjsFileName}`)
				const $app = new Application.default()
				await $app.main()
			} catch (err) {
				console.error(err)
				const mainapp = document.getElementById('mainapp')
				const wrapper = document.createElement('div')
				const heading = document.createElement('h1')
				heading.style.color = 'red'
				heading.textContent = err.status === 401 ? 'Need Authentication Access' : 'Module Error'
				const msgDiv = document.createElement('div')
				msgDiv.textContent = err?.message || 'Unknown error'
				wrapper.appendChild(heading)
				wrapper.appendChild(msgDiv)
				mainapp.replaceChildren(wrapper)
			} finally {
				removeLoadingIndicator()
			}
		})
	} catch (error) {
		console.error(error)
	}
}

preventBackNavigation()
registerJavascriptUrlGuard()
start()
