CREATE TABLE project(id TEXT PRIMARY KEY,name TEXT,client TEXT,created_at TEXT);
CREATE TABLE zone(id TEXT PRIMARY KEY,project_id TEXT REFERENCES project(id),name TEXT);
CREATE TABLE revision(id TEXT PRIMARY KEY,zone_id TEXT,rev TEXT,drawing_id TEXT);
CREATE TABLE dimension_group(id TEXT PRIMARY KEY,revision_id TEXT,name TEXT,source_type TEXT,confidence REAL,verified_by TEXT);
CREATE TABLE boq_item(id TEXT PRIMARY KEY,project_id TEXT,section TEXT,code TEXT,description TEXT,unit TEXT,quantity REAL,rate REAL,ef REAL,formula TEXT);
CREATE TABLE rate_library(id TEXT PRIMARY KEY,code TEXT,material REAL,labour REAL,plant REAL,subcontract REAL,overhead_pct REAL,profit_pct REAL);
CREATE TABLE bid(id TEXT PRIMARY KEY,boq_item_id TEXT,vendor TEXT,rate REAL,exclusions TEXT);
CREATE TABLE variation(id TEXT PRIMARY KEY,project_id TEXT,code TEXT,delta_qty REAL,delta_cost REAL,status TEXT);
