CREATE TABLE report_visitors (
    stamp text NOT NULL,
    visit_day date NOT NULL,
    visitor bytea NOT NULL,
    PRIMARY KEY (stamp, visit_day, visitor)
);
CREATE INDEX report_visitors_expiry ON report_visitors (visit_day);

CREATE TABLE report_embeds (
    stamp text NOT NULL,
    visit_day date NOT NULL,
    loads bigint NOT NULL,
    PRIMARY KEY (stamp, visit_day)
);
CREATE INDEX report_embeds_expiry ON report_embeds (visit_day);
