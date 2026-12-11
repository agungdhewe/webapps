import crypto from 'node:crypto';
import { handleError } from './routers/handleError.js';

/**
 * Middleware/helper untuk memvalidasi X-CSRF-Token pada request yang mengubah state.
 * Dapat digunakan sebagai middleware Express (`router.use(validateCsrf)`) maupun dipanggil langsung (`if (!validateCsrf(req, res)) return`).
 * @param {object} req - Express request object
 * @param {object} res - Express response object
 * @param {Function} [next] - Express next middleware function
 * @returns {boolean} True jika valid atau dikecualikan, false jika tidak valid
 */
export function validateCsrf(req, res, next) {
	try {
		const stateChangingMethods = ['POST', 'PUT', 'DELETE', 'PATCH'];
		if (!stateChangingMethods.includes(req.method)) {
			if (typeof next === 'function') next();
			return true;
		}

		const csrfHeader = req.headers['x-csrf-token'];
		const csrfSession = req.session?.csrfToken;
		if (!csrfHeader || !csrfSession || typeof csrfHeader !== 'string') {
			const err = new Error('CSRF token tidak valid');
			err.status = 403;
			handleError(err, req, res);
			return false;
		}

		const bufHeader = Buffer.from(csrfHeader);
		const bufSession = Buffer.from(csrfSession);
		if (bufHeader.length !== bufSession.length || !crypto.timingSafeEqual(bufHeader, bufSession)) {
			const err = new Error('CSRF token tidak valid');
			err.status = 403;
			handleError(err, req, res);
			return false;
		}

		if (typeof next === 'function') next();
		return true;
	} catch (error) {
		handleError(error, req, res);
		return false;
	}
}
