-- Schéma de la base : gestion des réclamations et incidents.
-- ATTENTION : ce script supprime puis recrée toutes les tables.
DROP TABLE IF EXISTS notifications, commentaires, historique, pieces_jointes,
  reclamations, utilisateurs, role_permissions, permissions, roles CASCADE;

CREATE TABLE roles (
  id          SERIAL PRIMARY KEY,
  nom         VARCHAR(30) NOT NULL UNIQUE,
  description TEXT NOT NULL
);

CREATE TABLE permissions (
  code        VARCHAR(50) PRIMARY KEY,
  description TEXT NOT NULL
);

CREATE TABLE role_permissions (
  role_id         INT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_code VARCHAR(50) NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_code)
);

CREATE TABLE utilisateurs (
  id            SERIAL PRIMARY KEY,
  nom           VARCHAR(80)  NOT NULL,
  prenom        VARCHAR(80)  NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE CHECK (email = lower(email)),
  telephone     VARCHAR(30),
  mot_de_passe  VARCHAR(100) NOT NULL, -- empreinte bcrypt, jamais le mot de passe
  role_id       INT NOT NULL REFERENCES roles(id),
  actif         BOOLEAN NOT NULL DEFAULT TRUE,
  date_creation TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE reclamations (
  id               SERIAL PRIMARY KEY,
  reference        TEXT GENERATED ALWAYS AS ('REC-' || CASE WHEN id < 100000
                     THEN lpad(id::text, 5, '0') ELSE id::text END) STORED UNIQUE,
  titre            VARCHAR(150) NOT NULL,
  description      TEXT NOT NULL,
  categorie        VARCHAR(20) NOT NULL DEFAULT 'AUTRE'
                   CHECK (categorie IN ('INFORMATIQUE','RESEAU','ELECTRICITE','PLOMBERIE','MOBILIER','ADMINISTRATIF','AUTRE')),
  localisation     VARCHAR(150),
  priorite         VARCHAR(10) NOT NULL DEFAULT 'NORMALE'
                   CHECK (priorite IN ('BASSE','NORMALE','HAUTE','CRITIQUE')),
  statut           VARCHAR(12) NOT NULL DEFAULT 'OUVERTE'
                   CHECK (statut IN ('OUVERTE','AFFECTEE','EN_COURS','EN_ATTENTE','RESOLUE','CLOTUREE','REJETEE')),
  auteur_id        INT NOT NULL REFERENCES utilisateurs(id),
  technicien_id    INT REFERENCES utilisateurs(id),
  date_creation    TIMESTAMPTZ NOT NULL DEFAULT now(),
  date_maj         TIMESTAMPTZ NOT NULL DEFAULT now(),
  date_affectation TIMESTAMPTZ,
  date_resolution  TIMESTAMPTZ,
  date_cloture     TIMESTAMPTZ
);
CREATE INDEX idx_reclamations_auteur     ON reclamations(auteur_id);
CREATE INDEX idx_reclamations_technicien ON reclamations(technicien_id);
CREATE INDEX idx_reclamations_statut     ON reclamations(statut);

CREATE TABLE pieces_jointes (
  id             SERIAL PRIMARY KEY,
  reclamation_id INT NOT NULL REFERENCES reclamations(id) ON DELETE CASCADE,
  auteur_id      INT NOT NULL REFERENCES utilisateurs(id),
  nom_original   VARCHAR(255) NOT NULL,
  nom_stocke     VARCHAR(100) NOT NULL UNIQUE,
  type_mime      VARCHAR(100) NOT NULL,
  taille         INT NOT NULL,
  date_ajout     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_pieces_reclamation ON pieces_jointes(reclamation_id);

-- Journal des interventions : chaque action laisse une trace.
CREATE TABLE historique (
  id              SERIAL PRIMARY KEY,
  reclamation_id  INT NOT NULL REFERENCES reclamations(id) ON DELETE CASCADE,
  acteur_id       INT NOT NULL REFERENCES utilisateurs(id),
  action          VARCHAR(20) NOT NULL CHECK (action IN ('CREATION','AFFECTATION','STATUT','PRIORITE')),
  ancienne_valeur TEXT,
  nouvelle_valeur TEXT,
  commentaire     TEXT,
  date_action     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_historique_reclamation ON historique(reclamation_id);

CREATE TABLE commentaires (
  id             SERIAL PRIMARY KEY,
  reclamation_id INT NOT NULL REFERENCES reclamations(id) ON DELETE CASCADE,
  auteur_id      INT NOT NULL REFERENCES utilisateurs(id),
  contenu        TEXT NOT NULL,
  interne        BOOLEAN NOT NULL DEFAULT FALSE, -- visible seulement par l'équipe technique
  date_creation  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_commentaires_reclamation ON commentaires(reclamation_id);

CREATE TABLE notifications (
  id              SERIAL PRIMARY KEY,
  destinataire_id INT NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  reclamation_id  INT REFERENCES reclamations(id) ON DELETE CASCADE,
  message         TEXT NOT NULL,
  lue             BOOLEAN NOT NULL DEFAULT FALSE,
  date_creation   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_notifications_destinataire ON notifications(destinataire_id, lue);

-- Données de référence
INSERT INTO roles (nom, description) VALUES
  ('ADMINISTRATEUR', 'Gestion globale de la plateforme'),
  ('SUPERVISEUR',    'Affectation et suivi des interventions'),
  ('TECHNICIEN',     'Prise en charge et résolution des incidents'),
  ('UTILISATEUR',    'Déclaration et suivi des incidents');

INSERT INTO permissions (code, description) VALUES
  ('utilisateurs:gerer',       'Créer, modifier et désactiver des comptes'),
  ('roles:gerer',              'Modifier les permissions des rôles'),
  ('reclamations:creer',       'Déposer une réclamation'),
  ('reclamations:voir_toutes', 'Consulter toutes les réclamations'),
  ('reclamations:supprimer',   'Supprimer définitivement une réclamation'),
  ('interventions:affecter',   'Affecter un technicien et piloter les statuts'),
  ('interventions:priorite',   'Modifier la priorité'),
  ('interventions:traiter',    'Prendre en charge et traiter un incident'),
  ('statistiques:voir',        'Consulter le tableau de bord');

INSERT INTO role_permissions (role_id, permission_code)
SELECT r.id, p.code FROM roles r JOIN permissions p ON
     r.nom = 'ADMINISTRATEUR'
  OR (r.nom = 'SUPERVISEUR' AND p.code IN ('reclamations:creer','reclamations:voir_toutes',
      'interventions:affecter','interventions:priorite','statistiques:voir'))
  OR (r.nom = 'TECHNICIEN'  AND p.code IN ('reclamations:creer','interventions:traiter'))
  OR (r.nom = 'UTILISATEUR' AND p.code = 'reclamations:creer');
