import * as React from "react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import {
  getApiKeySettings,
  saveApiKeySettings,
  testConnection,
  type ApiKeySettings,
  type SettingsTestResult,
} from "@/lib/api";

export function SettingsPage() {
  const [settings, setSettings] = useState<ApiKeySettings>(() => getApiKeySettings());
  const [showKeys, setShowKeys] = useState(false);
  const [saved, setSaved] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<SettingsTestResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const update = (key: keyof ApiKeySettings, value: string) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const handleSave = () => {
    saveApiKeySettings(settings);
    setSettings(getApiKeySettings());
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2500);
  };

  const handleClear = () => {
    saveApiKeySettings({});
    setSettings({});
    setResult(null);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2500);
  };

  const handleTest = async () => {
    setTesting(true);
    setError(null);
    setResult(null);
    try {
      // Save first so the headers used by the test match what will be sent.
      saveApiKeySettings(settings);
      const response = await testConnection(settings);
      setResult(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connection test failed");
    } finally {
      setTesting(false);
    }
  };

  const hasLlmKey = Boolean(settings.apiKey?.trim());
  const hasSearchKey = Boolean(settings.searchKey?.trim());

  return (
    <div className="page">
      <main className="page-main">
        <div className="container py-8 lg:py-12 max-w-4xl">
          <nav className="breadcrumbs mb-4" aria-label="Breadcrumb">
            <Link to="/" className="breadcrumbs-separator">Home</Link>
            <span className="breadcrumbs-separator" aria-hidden="true">/</span>
            <span className="breadcrumbs-current">API Key Settings</span>
          </nav>

          <div className="mb-8">
            <h1 className="text-3xl lg:text-4xl font-extrabold tracking-tight mb-2">
              API Key Settings
            </h1>
            <p className="text-slate-600 max-w-2xl">
              Bring your own LLM and search keys. They are saved in this browser
              only and sent with the requests that need them — never stored on
              the server or written to logs. Without keys, BriefReady falls back
              to its built-in rule-based analysis and curated references.
            </p>
          </div>

          {error && (
            <Alert variant="error" className="mb-6">
              <AlertTitle>Test failed</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle>Your keys</CardTitle>
                    <CardDescription>
                      OpenAI-compatible LLM endpoint + optional Tavily search key.
                    </CardDescription>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    onClick={() => setShowKeys((value) => !value)}
                  >
                    {showKeys ? "Hide keys" : "Show keys"}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="llm-key">LLM API key</Label>
                    <Badge variant={hasLlmKey ? "success" : "default"}>
                      {hasLlmKey ? "Configured" : "Optional"}
                    </Badge>
                  </div>
                  <Input
                    id="llm-key"
                    type={showKeys ? "text" : "password"}
                    value={settings.apiKey || ""}
                    onChange={(e) => update("apiKey", e.target.value)}
                    placeholder="sk-..."
                    autoComplete="off"
                  />
                  <p className="text-xs text-slate-500">
                    Used for deeper requirement extraction, definitions, and
                    better questions. Per-request only.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="llm-base">API base URL</Label>
                    <Input
                      id="llm-base"
                      value={settings.apiBase || ""}
                      onChange={(e) => update("apiBase", e.target.value)}
                      placeholder="https://api.openai.com/v1"
                      autoComplete="off"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="llm-model">Model</Label>
                    <Input
                      id="llm-model"
                      value={settings.model || ""}
                      onChange={(e) => update("model", e.target.value)}
                      placeholder="gpt-4o-mini"
                      autoComplete="off"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="search-key">Search API key (Tavily)</Label>
                    <Badge variant={hasSearchKey ? "success" : "default"}>
                      {hasSearchKey ? "Configured" : "Optional"}
                    </Badge>
                  </div>
                  <Input
                    id="search-key"
                    type={showKeys ? "text" : "password"}
                    value={settings.searchKey || ""}
                    onChange={(e) => update("searchKey", e.target.value)}
                    placeholder="tvly-..."
                    autoComplete="off"
                  />
                  <p className="text-xs text-slate-500">
                    Fetches live visual/functional reference websites. Without
                    it, the gallery uses curated, domain-aware references.
                  </p>
                </div>

                <div className="flex flex-wrap gap-3 border-t pt-5">
                  <Button type="button" onClick={handleSave}>
                    {saved ? "Saved!" : "Save keys"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleTest}
                    disabled={testing}
                  >
                    {testing ? "Testing…" : "Test connection"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={handleClear}
                    disabled={!hasLlmKey && !hasSearchKey && !settings.apiBase && !settings.model}
                  >
                    Clear keys
                  </Button>
                </div>

                {result && (
                  <div className="space-y-3">
                    <Alert variant={result.llm.ok ? "success" : "warning"}>
                      <AlertTitle>
                        LLM: {result.llm.ok ? "Connected" : "Not connected"}
                      </AlertTitle>
                      <AlertDescription>
                        {result.llm.message}
                        {result.llm.model ? ` (${result.llm.model})` : ""}
                      </AlertDescription>
                    </Alert>
                    <Alert variant={result.search.ok ? "success" : "warning"}>
                      <AlertTitle>
                        Search: {result.search.ok ? "Connected" : "Not connected"}
                      </AlertTitle>
                      <AlertDescription>{result.search.message}</AlertDescription>
                    </Alert>
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">How keys are used</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm text-slate-600">
                  <p>
                    Keys are sent as <code>x-llm-api-key</code>,{" "}
                    <code>x-llm-api-base</code>, <code>x-llm-model</code>, and{" "}
                    <code>x-search-api-key</code> headers on the relevant
                    requests.
                  </p>
                  <p>
                    The backend uses them for that single request and discards
                    them. Server environment variables remain the fallback.
                  </p>
                  <p>
                    Clearing your browser storage removes the saved keys.
                  </p>
                </CardContent>
              </Card>

              <Card className="bg-slate-50 border-slate-200">
                <CardContent className="p-5">
                  <p className="text-sm font-semibold text-slate-900 mb-1">
                    No keys? Everything still works.
                  </p>
                  <p className="text-sm text-slate-600">
                    BriefReady uses rule-based analysis, curated references, and
                    local generation — no external calls required.
                  </p>
                  <Link to="/analyze" className="btn btn-outline btn-sm mt-4">
                    Back to Analyze
                  </Link>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
