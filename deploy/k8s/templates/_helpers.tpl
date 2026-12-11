{{/* PHASE-059 (W-165 — T-13, D-15): the chart's name/label helpers (the
     standard shape — nothing exotic; docker-compose stays canonical). */}}
{{- define "erp-platform.name" -}}
{{- printf "%s" .Release.Name | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "erp-platform.labels" -}}
app.kubernetes.io/name: erp-platform
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/part-of: erp-platform
{{- end -}}

{{- define "erp-platform.apiImage" -}}
{{ .Values.image.registry }}/{{ .Values.image.api.repository }}:{{ .Values.image.api.tag }}
{{- end -}}

{{- define "erp-platform.webImage" -}}
{{ .Values.image.registry }}/{{ .Values.image.web.repository }}:{{ .Values.image.web.tag }}
{{- end -}}

{{/* The full env contract: the plain values + the operator's Secret
     (the secretref:// grammar's plain-value floor — a plain value NEVER
     changes behavior; W-160's own compatibility law). */}}
{{- define "erp-platform.envFrom" -}}
env:
  {{- range $key, $value := .Values.env }}
  - name: {{ $key }}
    value: {{ $value | quote }}
  {{- end }}
envFrom:
  - secretRef:
      name: {{ .Values.secretEnvFrom | quote }}
{{- end -}}
