.PHONY: install dev build preview deploy

install:
	npm install

dev:
	npm run dev

build:
	npm run build

preview: build
	npm run preview

deploy:
	tools/deploy.sh
