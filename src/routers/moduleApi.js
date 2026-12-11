import context from './../context.js'
import * as helper from './../helper.js'
import { handleError } from './handleError.js'
import { validateCsrf } from './../validateCsrf.js'
import { getRedisClient } from './../session.js'
import * as path from 'path'

const IDEMPOTENCY_TTL_SEC = 5 * 60
const IDEMPOTENCY_TTL_MS = IDEMPOTENCY_TTL_SEC * 1000


export async function moduleApi(req, res, next) {
	
	const moduleName = req.params.modulename;
	const methodName = req.params.method


	// sanitasi moduleName
	if (typeof moduleName !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(moduleName)) {
		const err = new Error(`invalid module: '${moduleName}'`)
		err.status = 400
		return handleError(err, req, res)
	}

	// sanitasi methodName
	if (typeof methodName !== 'string' || !/^[a-zA-Z0-9-]+$/.test(methodName)) {
		const err = new Error(`invalid method: '${methodName}'`)
		err.status = 400
		return handleError(err, req, res)
	}
	
	// untuk method selain ini, perlu ada validasi Csrf
	if (methodName !== 'init') {
		if (!validateCsrf(req, res)) return;
	}


	const options = {
		apiDir: path.join(context.getRootDirectory(), 'src', 'apis')
	}

	const rawIdempotencyKey = req.headers['x-idempotency-key']
	const idempotencyCacheKey = (methodName !== 'init' && typeof rawIdempotencyKey === 'string' && rawIdempotencyKey.trim() !== '')
		? `idemp:${req.sessionID || 'anon'}:${moduleName}:${methodName}:${rawIdempotencyKey.trim()}`
		: null

	const redis = idempotencyCacheKey ? getRedisClient() : null

	if (idempotencyCacheKey) {
		if (redis) {
			const acquired = await redis.set(
				idempotencyCacheKey,
				JSON.stringify({ status: 'processing' }),
				{ NX: true, EX: IDEMPOTENCY_TTL_SEC }
			)
			if (acquired === null) {
				const raw = await redis.get(idempotencyCacheKey)
				if (raw) {
					const cached = JSON.parse(raw)
					if (cached.status === 'processing') {
						const err = new Error('Request sedang diproses')
						err.status = 409
						return handleError(err, req, res)
					}
					if (cached.status === 'completed') {
						return res.json(cached.response)
					}
				}
			}
		} else {
			const cached = idempotencyCache.get(idempotencyCacheKey)
			if (cached) {
				if (cached.status === 'processing') {
					const err = new Error('Request sedang diproses')
					err.status = 409
					return handleError(err, req, res)
				}
				if (cached.expiresAt > Date.now()) {
					return res.json(cached.response)
				}
				idempotencyCache.delete(idempotencyCacheKey)
			}
			idempotencyCache.set(idempotencyCacheKey, { status: 'processing', expiresAt: Date.now() + IDEMPOTENCY_TTL_MS })
		}
	}

	try {

		const ModuleClass = await helper.importApiModule(moduleName, options)
		const method = helper.kebabToCamel(methodName);
		if (ModuleClass === undefined) {
			throw new Error(`invalid module: '${moduleName}'`)
		}

		//TODO: Validasi tipe/struktur req.body (pastikan plain object & batasi ukuran payload)
		const requestedBody = req.body
		const module = new ModuleClass(req, res, next)
		//TODO: Pastikan handleRequest memvalidasi allowlist method yang boleh dipanggil (hindari prototype/internal method)
		const result = await module.handleRequest(method, requestedBody)
		const response = {
			code: 0,
			result: result
		}
		if (idempotencyCacheKey) {
			if (redis) {
				await redis.set(
					idempotencyCacheKey,
					JSON.stringify({ status: 'completed', response }),
					{ EX: IDEMPOTENCY_TTL_SEC }
				)
			} else {
				idempotencyCache.set(idempotencyCacheKey, {
					status: 'completed',
					response,
					expiresAt: Date.now() + IDEMPOTENCY_TTL_MS
				})
				setTimeout(() => idempotencyCache.delete(idempotencyCacheKey), IDEMPOTENCY_TTL_MS).unref?.()
			}
		}
		res.json(response)
	} catch (err) {
		if (idempotencyCacheKey) {
			if (redis) {
				await redis.del(idempotencyCacheKey).catch(() => {})
			} else {
				idempotencyCache.delete(idempotencyCacheKey)
			}
		}
		handleError(err, req, res)
	}

}