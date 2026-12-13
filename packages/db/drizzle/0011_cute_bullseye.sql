-- Sprint 6: config_snippet (campo único) vira um arquivo "Configuração" em
-- library_snippets antes da coluna sair. Biblioteca que já tem arquivos
-- recebe o snippet no fim da lista; se "Configuração" já existe (título é
-- único sem diferenciar maiúsculas), entra como "Configuração (antiga)".
INSERT INTO "library_snippets" ("library_id", "title", "content", "position")
SELECT
	l."id",
	CASE
		WHEN EXISTS (
			SELECT 1 FROM "library_snippets" s
			WHERE s."library_id" = l."id" AND lower(s."title") = lower('Configuração')
		) THEN 'Configuração (antiga)'
		ELSE 'Configuração'
	END,
	l."config_snippet",
	COALESCE(
		(SELECT max(s."position") + 1 FROM "library_snippets" s WHERE s."library_id" = l."id"),
		0
	)
FROM "libraries" l
WHERE l."config_snippet" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "libraries" DROP COLUMN "config_snippet";
