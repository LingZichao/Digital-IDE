import * as vscode from 'vscode';
import * as fs from 'fs';
import { Fast } from './common';
import { AbsPath, MainOutput, ReportType } from '../global';
import { debounce } from '../global/util';

interface CacheEntry {
    mtime: number;
    data: Fast;
}

interface CacheData {
    version: string;
    entries: { [path: string]: CacheEntry };
}

export class CacheManager {
    private readonly storageKey = 'digital-ide.cache';
    private readonly currentVersion: string;
    private context: vscode.ExtensionContext;
    private cache: CacheData = { version: '0.0.0', entries: {} };
    private debouncedSave: () => void;

    constructor(context: vscode.ExtensionContext, version: string) {
        this.context = context;
        this.currentVersion = version;
        // 2s debounce save
        this.debouncedSave = debounce(() => this.save(), 2000);
        this.load();
    }

    private load() {
        this.cache = { version: this.currentVersion, entries: {} };
        const data = this.context.workspaceState.get<CacheData>(this.storageKey);
        if (!data) {
            return;
        }

        if (data.version === this.currentVersion) {
            this.cache = data;
        } else {
            MainOutput.report('Cache version mismatch, ignoring cache.', {
                level: ReportType.Info
            });
        }
    }

    public save() {
        this.context.workspaceState.update(this.storageKey, this.cache).then(undefined, (e) => {
            MainOutput.report('Failed to save cache ' + e, {
                level: ReportType.Error
            });
        });
    }

    public get(filePath: AbsPath, fileType: string): Fast | undefined {
        const entry = this.cache.entries[filePath];
        if (!entry) {
            return;
        }

        try {
            const stats = fs.statSync(filePath);
            // Allow a small time difference or exact match
            if (Math.abs(stats.mtimeMs - entry.mtime) < 100) {
                return entry.data;
            }
        } catch (e) {
            // File might not exist or error reading stats
        }
        
        return undefined;
    }

    public set(filePath: AbsPath, data: Fast) {
        try {
            const stats = fs.statSync(filePath);
            this.cache.entries[filePath] = {
                mtime: stats.mtimeMs,
                data: data
            };
            this.debouncedSave();
        } catch (e) {
            MainOutput.report('Failed to set cache for ' + filePath + ' ' + e, {
                level: ReportType.Error
            });
        }
    }
}
