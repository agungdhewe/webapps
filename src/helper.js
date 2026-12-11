import fs from 'fs/promises';
import fs_sync from 'fs';
import * as path from 'node:path';
import ejs from 'ejs'
import context from './context.js'
import { pathToFileURL } from 'url';



export function kebabToCamel(str) {
	return str
		.split('-')
		.map((part, index) =>
			index === 0 ? part : part.charAt(0).toUpperCase() + part.slice(1)
		)
		.join('');
}


export async function importApiModule(modulename, options = {}) {
	// jika mode debug, 
	// load api akan selalu dilakukan saat request (tanpa caching)

	const cached = context.isApiCached()
	const apiDir = options.apiDir || path.join('.', 'apis')
	//TODO: Validasi modulename dan pastikan path.resolve(apiPath) tetap berada di dalam path.resolve(apiDir) untuk mencegah Path Traversal
	const apiPath = path.join(apiDir, `${modulename}.api.js`)

	if (cached) {
		const modulePath = pathToFileURL(apiPath).href;
		return (await import(modulePath)).default;
	} else {
		const fullPath = new URL(apiPath, import.meta.url).pathname;
		const mtime = (await fs.stat(fullPath)).mtimeMs;
		const fileUrl = pathToFileURL(fullPath);
		fileUrl.search = `?v=${mtime}`;
		const module = await import(fileUrl.href);

		if (module.default === undefined) {
			throw new Error(`modul api '${modulename}' tidak mempunyai default class untuk import`)
		}

		return module.default;
	}
}




export async function isFileExists(filepath) {
	try {
		await fs.access(filepath);
		return true
	} catch (err) {
		return false
	}
}

export async function parseTemplate(tplFilePath, variables = {}) {
	const template = await fs.readFile(tplFilePath, 'utf-8');
	const content = ejs.render(template, { fs: fs_sync, ...variables })
	return content
}


export function createDefaultEjsVariable(req) {
	const appName = req.app.locals.appConfig.appName || ''
	const moduleName = req.params.modulename
	const libDebug = path.join(context.getWebappsDirectory(), 'templates', '_lib_debug.ejs')
	const libProduction = path.join(context.getWebappsDirectory(), 'templates', '_lib_production.ejs')
	const fgta5jsDebugMode = req.app.locals.appConfig.fgta5jsDebugMode
	const fgta5jsVersion = req.app.locals.appConfig.fgta5jsVersion
	const fgta5jsIntegrity = req.app.locals.appConfig.fgta5jsIntegrity
	const appDebugMode = req.app.locals.appConfig.appDebugMode

	const variables = {
		appName,
		moduleName,
		libDebug,
		libProduction,
		fgta5jsDebugMode,
		fgta5jsVersion,
		fgta5jsIntegrity,
		appDebugMode
	}

	return variables
}


export async function getProgramSetting(db, program_name, program_variance = '') {
	try {
		const sql = `
			select B.setting_name, B.setting_value, B.setting_data 
			from core.program A inner join core.programsetting B on B.program_id=A.program_id
			where
			A.program_name = $[program_name] and A.program_variance = $[program_variance]`

		const rows = await db.any(sql, {
			program_name,
			program_variance
		})

		let setting = {}
		for (let row of rows) {
			setting[row.setting_name] = {
				value: row.setting_value,
				data: row.setting_data
			}
		}

		return setting;
	} catch (err) {
		throw err
	}

}