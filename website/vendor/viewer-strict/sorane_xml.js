let wasm_bindgen = (function(exports) {
    let script_src;
    if (typeof document !== 'undefined' && document.currentScript !== null) {
        script_src = new URL(document.currentScript.src, location.href).toString();
    }

    /**
     * Audit an OOXML (`.docx` / `.xlsx` / `.pptx`) attachment for macros, active external links,
     * DDE, OLE/ActiveX, XXE, Zip Slip, encrypted containers, and review disclosures as JSON.
     * @param {Uint8Array | number[]} bytes
     * @param {string | null} [filename]
     * @returns {string}
     */
    function audit_ooxml_json(bytes, filename) {
        let deferred4_0;
        let deferred4_1;
        try {
            let ptr0, len0, ptr1, len1;
            try {
                ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
                len0 = WASM_VECTOR_LEN;
                ptr1 = isLikeNone(filename) ? 0 : passStringToWasm0(filename, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                len1 = WASM_VECTOR_LEN;
            } catch (e) {
                if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
                if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
                throw e;
            }
            const ret = wasm.audit_ooxml_json(ptr0, len0, ptr1, len1);
            var ptr3 = ret[0];
            var len3 = ret[1];
            if (ret[3]) {
                ptr3 = 0; len3 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred4_0 = ptr3;
            deferred4_1 = len3;
            return getStringFromWasm0(ptr3, len3);
        } finally {
            wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
        }
    }
    exports.audit_ooxml_json = audit_ooxml_json;

    /**
     * Statically audit raw PDF bytes for JS, active actions, XFA, URIs, embedded files, and Shadow Attacks.
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function audit_pdf_security_json(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.audit_pdf_security_json(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.audit_pdf_security_json = audit_pdf_security_json;

    /**
     * Return the static security audit for XML, XSL, SVG, ZIP, or PDF content as JSON.
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function audit_xml_security_json(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.audit_xml_security_json(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.audit_xml_security_json = audit_xml_security_json;

    /**
     * Build a zero-upload LTV upgrade request (SHA-256 digests + RFC 3161 TimeStampReq DER only).
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function build_ltv_upgrade_request_json(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.build_ltv_upgrade_request_json(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.build_ltv_upgrade_request_json = build_ltv_upgrade_request_json;

    /**
     * Compute a semantic XML diff report comparing two XML documents.
     * @param {Uint8Array | number[]} before_bytes
     * @param {Uint8Array | number[]} after_bytes
     * @returns {string}
     */
    function diff_xml_json(before_bytes, after_bytes) {
        let deferred4_0;
        let deferred4_1;
        try {
            let ptr0, len0, ptr1, len1;
            try {
                ptr0 = passArray8ToWasm0(before_bytes, wasm.__wbindgen_malloc);
                len0 = WASM_VECTOR_LEN;
                ptr1 = passArray8ToWasm0(after_bytes, wasm.__wbindgen_malloc);
                len1 = WASM_VECTOR_LEN;
            } catch (e) {
                if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
                if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
                throw e;
            }
            const ret = wasm.diff_xml_json(ptr0, len0, ptr1, len1);
            var ptr3 = ret[0];
            var len3 = ret[1];
            if (ret[3]) {
                ptr3 = 0; len3 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred4_0 = ptr3;
            deferred4_1 = len3;
            return getStringFromWasm0(ptr3, len3);
        } finally {
            wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
        }
    }
    exports.diff_xml_json = diff_xml_json;

    /**
     * Disarm and reconstruct raw XML, SVG, or ZIP bytes using Content Disarm & Reconstruction (CDR),
     * returning a JSON object with `kind`, `mime_type`, `extension`, `report`, optional `output_base64`,
     * and optional `sarif_json`.
     * @param {Uint8Array | number[]} bytes
     * @param {string | null} [options_json]
     * @returns {string}
     */
    function disarm_document_json(bytes, options_json) {
        let deferred4_0;
        let deferred4_1;
        try {
            let ptr0, len0, ptr1, len1;
            try {
                ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
                len0 = WASM_VECTOR_LEN;
                ptr1 = isLikeNone(options_json) ? 0 : passStringToWasm0(options_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                len1 = WASM_VECTOR_LEN;
            } catch (e) {
                if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
                if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
                throw e;
            }
            const ret = wasm.disarm_document_json(ptr0, len0, ptr1, len1);
            var ptr3 = ret[0];
            var len3 = ret[1];
            if (ret[3]) {
                ptr3 = 0; len3 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred4_0 = ptr3;
            deferred4_1 = len3;
            return getStringFromWasm0(ptr3, len3);
        } finally {
            wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
        }
    }
    exports.disarm_document_json = disarm_document_json;

    /**
     * @param {Uint8Array | number[]} bytes
     * @param {string} kind
     * @param {string} profile
     * @returns {string}
     */
    function disarm_local_document_json(bytes, kind, profile) {
        let deferred5_0;
        let deferred5_1;
        try {
            let ptr0, len0, ptr1, len1, ptr2, len2;
            try {
                ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
                len0 = WASM_VECTOR_LEN;
                ptr1 = passStringToWasm0(kind, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                len1 = WASM_VECTOR_LEN;
                ptr2 = passStringToWasm0(profile, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                len2 = WASM_VECTOR_LEN;
            } catch (e) {
                if (ptr2) { wasm.__wbindgen_free(ptr2, len2 * 1, 1); }
                if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
                if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
                throw e;
            }
            const ret = wasm.disarm_local_document_json(ptr0, len0, ptr1, len1, ptr2, len2);
            var ptr4 = ret[0];
            var len4 = ret[1];
            if (ret[3]) {
                ptr4 = 0; len4 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred5_0 = ptr4;
            deferred5_1 = len4;
            return getStringFromWasm0(ptr4, len4);
        } finally {
            wasm.__wbindgen_free(deferred5_0, deferred5_1, 1);
        }
    }
    exports.disarm_local_document_json = disarm_local_document_json;

    /**
     * Auto-detect PLATEAU CityGML, LandXML, or GSI DEM (XML or ZIP) and export as Binary glTF 2.0 (GLB).
     * @param {Uint8Array | number[]} bytes
     * @param {string | null} [color_mode]
     * @returns {Uint8Array}
     */
    function export_3d_glb(bytes, color_mode) {
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = isLikeNone(color_mode) ? 0 : passStringToWasm0(color_mode, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.export_3d_glb(ptr0, len0, ptr1, len1);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v3 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v3;
    }
    exports.export_3d_glb = export_3d_glb;

    /**
     * Auto-detect PLATEAU CityGML, LandXML, or GSI DEM (XML or ZIP) and export as Wavefront OBJ.
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function export_3d_obj(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.export_3d_obj(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.export_3d_obj = export_3d_obj;

    /**
     * Export a PLATEAU CityGML document as an RFC 7946 GeoJSON FeatureCollection string.
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function export_plateau_geojson(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.export_plateau_geojson(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.export_plateau_geojson = export_plateau_geojson;

    /**
     * Export a PLATEAU CityGML document as a binary glTF 2.0 (GLB) byte buffer.
     * @param {Uint8Array | number[]} bytes
     * @param {string | null} [color_mode]
     * @returns {Uint8Array}
     */
    function export_plateau_glb(bytes, color_mode) {
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = isLikeNone(color_mode) ? 0 : passStringToWasm0(color_mode, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.export_plateau_glb(ptr0, len0, ptr1, len1);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v3 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v3;
    }
    exports.export_plateau_glb = export_plateau_glb;

    /**
     * Export a PLATEAU CityGML document as a Wavefront OBJ 3D mesh string.
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function export_plateau_obj(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.export_plateau_obj(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.export_plateau_obj = export_plateau_obj;

    /**
     * Extract full-document character and IVS coverage from rendered HTML.
     * @param {string} html
     * @returns {string}
     */
    function extract_font_coverage_html_json(html) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passStringToWasm0(html, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.extract_font_coverage_html_json(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.extract_font_coverage_html_json = extract_font_coverage_html_json;

    /**
     * Extract full-document character and IVS coverage from raw XML bytes (for unified Bunsen Mincho
     * static chunk loading or dynamic `sorane-font` subsetting).
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function extract_font_coverage_xml_json(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.extract_font_coverage_xml_json(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.extract_font_coverage_xml_json = extract_font_coverage_xml_json;

    /**
     * Extract a single embedded file payload from a PDF document for the local viewer.
     * @param {Uint8Array | number[]} bytes
     * @param {string} entry_name
     * @returns {Uint8Array}
     */
    function extract_local_pdf_embedded_bytes(bytes, entry_name) {
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(entry_name, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.extract_local_pdf_embedded_bytes(ptr0, len0, ptr1, len1);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v3 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v3;
    }
    exports.extract_local_pdf_embedded_bytes = extract_local_pdf_embedded_bytes;

    /**
     * @param {Uint8Array | number[]} bytes
     * @param {string} entry_path
     * @returns {Uint8Array}
     */
    function extract_local_zip_entry_bytes(bytes, entry_path) {
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(entry_path, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.extract_local_zip_entry_bytes(ptr0, len0, ptr1, len1);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v3 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v3;
    }
    exports.extract_local_zip_entry_bytes = extract_local_zip_entry_bytes;

    /**
     * Auto-detect PLATEAU CityGML, LandXML, or GSI DEM (XML or ZIP) and return a unified tagged 3D scene JSON.
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function inspect_3d_scene_json(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.inspect_3d_scene_json(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.inspect_3d_scene_json = inspect_3d_scene_json;

    /**
     * Inspect an OOXML attachment's OPC metadata, structure, media assets, and unrendered objects as JSON.
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function inspect_ooxml_json(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.inspect_ooxml_json(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.inspect_ooxml_json = inspect_ooxml_json;

    /**
     * Inspect raw PDF bytes and return structured metadata, XMP, text, and embedded file list as JSON.
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function inspect_pdf_json(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.inspect_pdf_json(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.inspect_pdf_json = inspect_pdf_json;

    /**
     * Extract a compact local-metric 3D scene JSON for interactive client-side PLATEAU rendering.
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function inspect_plateau_3d_scene_json(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.inspect_plateau_3d_scene_json(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.inspect_plateau_3d_scene_json = inspect_plateau_3d_scene_json;

    /**
     * Inspect raw XML or ZIP bytes and return rendered HTML summary markup.
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function inspect_xml_html(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.inspect_xml_html(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.inspect_xml_html = inspect_xml_html;

    /**
     * Inspect raw XML or ZIP bytes and return a JSON-serialized [`crate::GovDocument`].
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function inspect_xml_json(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.inspect_xml_json(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.inspect_xml_json = inspect_xml_json;

    /**
     * Inspect raw XML or ZIP bytes and return rendered Markdown.
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function inspect_xml_markdown(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.inspect_xml_markdown(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.inspect_xml_markdown = inspect_xml_markdown;

    /**
     * Inspect raw XML or ZIP bytes and return a standalone printable HTML document with `@page` print CSS.
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function inspect_xml_printable_html(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.inspect_xml_printable_html(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.inspect_xml_printable_html = inspect_xml_printable_html;

    /**
     * Inspect raw XML or ZIP bytes and return a summary SVG card.
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function inspect_xml_svg(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.inspect_xml_svg(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.inspect_xml_svg = inspect_xml_svg;

    /**
     * Inspect raw XML or ZIP bytes with custom JSON view definitions and return rendered HTML summary markup.
     * @param {Uint8Array | number[]} bytes
     * @param {string} views_json
     * @returns {string}
     */
    function inspect_xml_with_views_html(bytes, views_json) {
        let deferred4_0;
        let deferred4_1;
        try {
            let ptr0, len0, ptr1, len1;
            try {
                ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
                len0 = WASM_VECTOR_LEN;
                ptr1 = passStringToWasm0(views_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                len1 = WASM_VECTOR_LEN;
            } catch (e) {
                if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
                if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
                throw e;
            }
            const ret = wasm.inspect_xml_with_views_html(ptr0, len0, ptr1, len1);
            var ptr3 = ret[0];
            var len3 = ret[1];
            if (ret[3]) {
                ptr3 = 0; len3 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred4_0 = ptr3;
            deferred4_1 = len3;
            return getStringFromWasm0(ptr3, len3);
        } finally {
            wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
        }
    }
    exports.inspect_xml_with_views_html = inspect_xml_with_views_html;

    /**
     * Inspect raw XML or ZIP bytes with one or more custom JSON view definitions (object or array)
     * and return a JSON-serialized [`crate::GovDocument`].
     * @param {Uint8Array | number[]} bytes
     * @param {string} views_json
     * @returns {string}
     */
    function inspect_xml_with_views_json(bytes, views_json) {
        let deferred4_0;
        let deferred4_1;
        try {
            let ptr0, len0, ptr1, len1;
            try {
                ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
                len0 = WASM_VECTOR_LEN;
                ptr1 = passStringToWasm0(views_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                len1 = WASM_VECTOR_LEN;
            } catch (e) {
                if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
                if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
                throw e;
            }
            const ret = wasm.inspect_xml_with_views_json(ptr0, len0, ptr1, len1);
            var ptr3 = ret[0];
            var len3 = ret[1];
            if (ret[3]) {
                ptr3 = 0; len3 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred4_0 = ptr3;
            deferred4_1 = len3;
            return getStringFromWasm0(ptr3, len3);
        } finally {
            wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
        }
    }
    exports.inspect_xml_with_views_json = inspect_xml_with_views_json;

    /**
     * Inspect raw XML or ZIP bytes with custom JSON view definitions and return rendered Markdown.
     * @param {Uint8Array | number[]} bytes
     * @param {string} views_json
     * @returns {string}
     */
    function inspect_xml_with_views_markdown(bytes, views_json) {
        let deferred4_0;
        let deferred4_1;
        try {
            let ptr0, len0, ptr1, len1;
            try {
                ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
                len0 = WASM_VECTOR_LEN;
                ptr1 = passStringToWasm0(views_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                len1 = WASM_VECTOR_LEN;
            } catch (e) {
                if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
                if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
                throw e;
            }
            const ret = wasm.inspect_xml_with_views_markdown(ptr0, len0, ptr1, len1);
            var ptr3 = ret[0];
            var len3 = ret[1];
            if (ret[3]) {
                ptr3 = 0; len3 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred4_0 = ptr3;
            deferred4_1 = len3;
            return getStringFromWasm0(ptr3, len3);
        } finally {
            wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
        }
    }
    exports.inspect_xml_with_views_markdown = inspect_xml_with_views_markdown;

    /**
     * Inspect raw XML or ZIP bytes with custom JSON view definitions and return a standalone printable HTML document.
     * @param {Uint8Array | number[]} bytes
     * @param {string} views_json
     * @returns {string}
     */
    function inspect_xml_with_views_printable_html(bytes, views_json) {
        let deferred4_0;
        let deferred4_1;
        try {
            let ptr0, len0, ptr1, len1;
            try {
                ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
                len0 = WASM_VECTOR_LEN;
                ptr1 = passStringToWasm0(views_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                len1 = WASM_VECTOR_LEN;
            } catch (e) {
                if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
                if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
                throw e;
            }
            const ret = wasm.inspect_xml_with_views_printable_html(ptr0, len0, ptr1, len1);
            var ptr3 = ret[0];
            var len3 = ret[1];
            if (ret[3]) {
                ptr3 = 0; len3 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred4_0 = ptr3;
            deferred4_1 = len3;
            return getStringFromWasm0(ptr3, len3);
        } finally {
            wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
        }
    }
    exports.inspect_xml_with_views_printable_html = inspect_xml_with_views_printable_html;

    /**
     * List registered format handlers (optionally including custom JSON view definitions)
     * as a JSON array matching `sorane-xml list-formats --json`.
     * @param {string | null} [views_json]
     * @returns {string}
     */
    function list_formats_json(views_json) {
        let deferred3_0;
        let deferred3_1;
        try {
            var ptr0 = isLikeNone(views_json) ? 0 : passStringToWasm0(views_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            var len0 = WASM_VECTOR_LEN;
            const ret = wasm.list_formats_json(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.list_formats_json = list_formats_json;

    /**
     * Match raw XML bytes against one or more declarative JSON view definitions (object or array),
     * returning a discriminated JSON object with `status` set to `"none"`, `"unique"`, or `"multiple"`.
     * @param {Uint8Array | number[]} bytes
     * @param {string} views_json
     * @returns {string}
     */
    function match_views_json(bytes, views_json) {
        let deferred4_0;
        let deferred4_1;
        try {
            let ptr0, len0, ptr1, len1;
            try {
                ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
                len0 = WASM_VECTOR_LEN;
                ptr1 = passStringToWasm0(views_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                len1 = WASM_VECTOR_LEN;
            } catch (e) {
                if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
                if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
                throw e;
            }
            const ret = wasm.match_views_json(ptr0, len0, ptr1, len1);
            var ptr3 = ret[0];
            var len3 = ret[1];
            if (ret[3]) {
                ptr3 = 0; len3 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred4_0 = ptr3;
            deferred4_1 = len3;
            return getStringFromWasm0(ptr3, len3);
        } finally {
            wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
        }
    }
    exports.match_views_json = match_views_json;

    /**
     * Parse an ETSI TS 119 602 JSON List of Trusted Entities (LoTE) payload into a JSON-serialized
     * [`crate::TrustListSnapshot`] (structural extraction only; verify JAdES signature first via
     * `verify_lote_jades_json` before trusting anchors).
     * @param {string} lote_json
     * @returns {string}
     */
    function parse_lote_json_str(lote_json) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passStringToWasm0(lote_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.parse_lote_json_str(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.parse_lote_json_str = parse_lote_json_str;

    /**
     * @param {Uint8Array | number[]} bytes
     * @param {string} kind
     * @returns {string}
     */
    function preview_local_document_json(bytes, kind) {
        let deferred4_0;
        let deferred4_1;
        try {
            let ptr0, len0, ptr1, len1;
            try {
                ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
                len0 = WASM_VECTOR_LEN;
                ptr1 = passStringToWasm0(kind, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                len1 = WASM_VECTOR_LEN;
            } catch (e) {
                if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
                if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
                throw e;
            }
            const ret = wasm.preview_local_document_json(ptr0, len0, ptr1, len1);
            var ptr3 = ret[0];
            var len3 = ret[1];
            if (ret[3]) {
                ptr3 = 0; len3 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred4_0 = ptr3;
            deferred4_1 = len3;
            return getStringFromWasm0(ptr3, len3);
        } finally {
            wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
        }
    }
    exports.preview_local_document_json = preview_local_document_json;

    /**
     * Run the unified one-shot security audit, inspection/Markdown extraction, and CDR pipeline
     * over raw XML, SVG, or ZIP bytes, returning a JSON-serialized [`crate::ProcessedDocument`].
     * @param {Uint8Array | number[]} bytes
     * @param {string | null} [options_json]
     * @returns {string}
     */
    function process_document_json(bytes, options_json) {
        let deferred4_0;
        let deferred4_1;
        try {
            let ptr0, len0, ptr1, len1;
            try {
                ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
                len0 = WASM_VECTOR_LEN;
                ptr1 = isLikeNone(options_json) ? 0 : passStringToWasm0(options_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                len1 = WASM_VECTOR_LEN;
            } catch (e) {
                if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
                if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
                throw e;
            }
            const ret = wasm.process_document_json(ptr0, len0, ptr1, len1);
            var ptr3 = ret[0];
            var len3 = ret[1];
            if (ret[3]) {
                ptr3 = 0; len3 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred4_0 = ptr3;
            deferred4_1 = len3;
            return getStringFromWasm0(ptr3, len3);
        } finally {
            wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
        }
    }
    exports.process_document_json = process_document_json;

    /**
     * Detect and redact or pseudonymize PII in an inspected XML document (`mode`: `"mask"` or `"pseudonymize"`).
     * @param {Uint8Array | number[]} bytes
     * @param {string | null} [mode]
     * @returns {string}
     */
    function redact_document_json(bytes, mode) {
        let deferred4_0;
        let deferred4_1;
        try {
            let ptr0, len0, ptr1, len1;
            try {
                ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
                len0 = WASM_VECTOR_LEN;
                ptr1 = isLikeNone(mode) ? 0 : passStringToWasm0(mode, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                len1 = WASM_VECTOR_LEN;
            } catch (e) {
                if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
                if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
                throw e;
            }
            const ret = wasm.redact_document_json(ptr0, len0, ptr1, len1);
            var ptr3 = ret[0];
            var len3 = ret[1];
            if (ret[3]) {
                ptr3 = 0; len3 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred4_0 = ptr3;
            deferred4_1 = len3;
            return getStringFromWasm0(ptr3, len3);
        } finally {
            wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
        }
    }
    exports.redact_document_json = redact_document_json;

    /**
     * Render an ETSI TS 119 102-2 XML `<vr:ValidationReport>` string from a JSON-serialized
     * `EidasValidationReport` (or JSON array of `{ report, signature_id?, document_name?, ... }`).
     * @param {string} eidas_reports_json
     * @returns {string}
     */
    function render_etsi_validation_report_xml_json(eidas_reports_json) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passStringToWasm0(eidas_reports_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.render_etsi_validation_report_xml_json(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.render_etsi_validation_report_xml_json = render_etsi_validation_report_xml_json;

    /**
     * Render an OOXML attachment (DOCX / XLSX / PPTX) into deterministic Strict-CSP HTML5 + CSS Paged Media
     * together with its Mode A [`crate::RenderEnvelope`] as JSON.
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function render_ooxml_html_json(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.render_ooxml_html_json(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.render_ooxml_html_json = render_ooxml_html_json;

    /**
     * Render an OOXML attachment into deterministic Lane C IR JSON together with its Mode A
     * [`crate::RenderEnvelope`] as JSON.
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function render_ooxml_ir_json(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.render_ooxml_ir_json(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.render_ooxml_ir_json = render_ooxml_ir_json;

    /**
     * Transform and sanitize an official document ZIP package and return a JSON summary object.
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function render_package_json(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.render_package_json(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.render_package_json = render_package_json;

    /**
     * Transform and sanitize an official document ZIP package using custom JSON view definitions
     * and return a JSON summary object.
     * @param {Uint8Array | number[]} bytes
     * @param {string} views_json
     * @returns {string}
     */
    function render_package_with_views_json(bytes, views_json) {
        let deferred4_0;
        let deferred4_1;
        try {
            let ptr0, len0, ptr1, len1;
            try {
                ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
                len0 = WASM_VECTOR_LEN;
                ptr1 = passStringToWasm0(views_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                len1 = WASM_VECTOR_LEN;
            } catch (e) {
                if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
                if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
                throw e;
            }
            const ret = wasm.render_package_with_views_json(ptr0, len0, ptr1, len1);
            var ptr3 = ret[0];
            var len3 = ret[1];
            if (ret[3]) {
                ptr3 = 0; len3 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred4_0 = ptr3;
            deferred4_1 = len3;
            return getStringFromWasm0(ptr3, len3);
        } finally {
            wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
        }
    }
    exports.render_package_with_views_json = render_package_with_views_json;

    /**
     * Render a single 1-indexed PDF page into a pure-Rust Strict-CSP-safe SVG string.
     * @param {Uint8Array | number[]} bytes
     * @param {number} page_number
     * @returns {string}
     */
    function render_pdf_page_svg(bytes, page_number) {
        let deferred4_0;
        let deferred4_1;
        try {
            const val2 = +page_number;
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.render_pdf_page_svg(ptr0, len0, val2);
            var ptr3 = ret[0];
            var len3 = ret[1];
            if (ret[3]) {
                ptr3 = 0; len3 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred4_0 = ptr3;
            deferred4_1 = len3;
            return getStringFromWasm0(ptr3, len3);
        } finally {
            wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
        }
    }
    exports.render_pdf_page_svg = render_pdf_page_svg;

    /**
     * Render up to `max_pages` (default 16) PDF pages into pure-Rust Strict-CSP-safe SVG markup as JSON.
     * @param {Uint8Array | number[]} bytes
     * @param {number | null} [max_pages]
     * @returns {string}
     */
    function render_pdf_pages_svg_json(bytes, max_pages) {
        let deferred4_0;
        let deferred4_1;
        try {
            const val2 = +(isLikeNone(max_pages) ? Number.MAX_SAFE_INTEGER : (max_pages) >>> 0);
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.render_pdf_pages_svg_json(ptr0, len0, val2);
            var ptr3 = ret[0];
            var len3 = ret[1];
            if (ret[3]) {
                ptr3 = 0; len3 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred4_0 = ptr3;
            deferred4_1 = len3;
            return getStringFromWasm0(ptr3, len3);
        } finally {
            wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
        }
    }
    exports.render_pdf_pages_svg_json = render_pdf_pages_svg_json;

    /**
     * Render an isometric 3D SVG for a PLATEAU CityGML document with optional JSON camera/color options.
     * @param {Uint8Array | number[]} bytes
     * @param {string | null} [options_json]
     * @returns {string}
     */
    function render_plateau_isometric_svg(bytes, options_json) {
        let deferred4_0;
        let deferred4_1;
        try {
            let ptr0, len0, ptr1, len1;
            try {
                ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
                len0 = WASM_VECTOR_LEN;
                ptr1 = isLikeNone(options_json) ? 0 : passStringToWasm0(options_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                len1 = WASM_VECTOR_LEN;
            } catch (e) {
                if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
                if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
                throw e;
            }
            const ret = wasm.render_plateau_isometric_svg(ptr0, len0, ptr1, len1);
            var ptr3 = ret[0];
            var len3 = ret[1];
            if (ret[3]) {
                ptr3 = 0; len3 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred4_0 = ptr3;
            deferred4_1 = len3;
            return getStringFromWasm0(ptr3, len3);
        } finally {
            wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
        }
    }
    exports.render_plateau_isometric_svg = render_plateau_isometric_svg;

    /**
     * Render a PPTX attachment into deterministic Strict-CSP SVGs together with its Mode A
     * [`crate::RenderEnvelope`] as JSON.
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function render_pptx_slides_svg_json(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.render_pptx_slides_svg_json(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.render_pptx_slides_svg_json = render_pptx_slides_svg_json;

    /**
     * Transform a single XML document using an explicit XSL stylesheet and return a JSON summary.
     * @param {Uint8Array | number[]} xml_bytes
     * @param {Uint8Array | number[]} xsl_bytes
     * @returns {string}
     */
    function render_xml_with_xsl_json(xml_bytes, xsl_bytes) {
        let deferred4_0;
        let deferred4_1;
        try {
            let ptr0, len0, ptr1, len1;
            try {
                ptr0 = passArray8ToWasm0(xml_bytes, wasm.__wbindgen_malloc);
                len0 = WASM_VECTOR_LEN;
                ptr1 = passArray8ToWasm0(xsl_bytes, wasm.__wbindgen_malloc);
                len1 = WASM_VECTOR_LEN;
            } catch (e) {
                if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
                if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
                throw e;
            }
            const ret = wasm.render_xml_with_xsl_json(ptr0, len0, ptr1, len1);
            var ptr3 = ret[0];
            var len3 = ret[1];
            if (ret[3]) {
                ptr3 = 0; len3 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred4_0 = ptr3;
            deferred4_1 = len3;
            return getStringFromWasm0(ptr3, len3);
        } finally {
            wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
        }
    }
    exports.render_xml_with_xsl_json = render_xml_with_xsl_json;

    /**
     * Transform a single XML document using an explicit XSL stylesheet and custom JSON view
     * definitions, returning a JSON summary.
     * @param {Uint8Array | number[]} xml_bytes
     * @param {Uint8Array | number[]} xsl_bytes
     * @param {string} views_json
     * @returns {string}
     */
    function render_xml_with_xsl_with_views_json(xml_bytes, xsl_bytes, views_json) {
        let deferred5_0;
        let deferred5_1;
        try {
            let ptr0, len0, ptr1, len1, ptr2, len2;
            try {
                ptr0 = passArray8ToWasm0(xml_bytes, wasm.__wbindgen_malloc);
                len0 = WASM_VECTOR_LEN;
                ptr1 = passArray8ToWasm0(xsl_bytes, wasm.__wbindgen_malloc);
                len1 = WASM_VECTOR_LEN;
                ptr2 = passStringToWasm0(views_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                len2 = WASM_VECTOR_LEN;
            } catch (e) {
                if (ptr2) { wasm.__wbindgen_free(ptr2, len2 * 1, 1); }
                if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
                if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
                throw e;
            }
            const ret = wasm.render_xml_with_xsl_with_views_json(ptr0, len0, ptr1, len1, ptr2, len2);
            var ptr4 = ret[0];
            var len4 = ret[1];
            if (ret[3]) {
                ptr4 = 0; len4 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred5_0 = ptr4;
            deferred5_1 = len4;
            return getStringFromWasm0(ptr4, len4);
        } finally {
            wasm.__wbindgen_free(deferred5_0, deferred5_1, 1);
        }
    }
    exports.render_xml_with_xsl_with_views_json = render_xml_with_xsl_with_views_json;

    /**
     * Validate one or more declarative JSON view definitions (object or array) and return
     * a JSON summary `{ "valid": true, "count": N, "ids": [...] }`.
     * @param {string} views_json
     * @returns {string}
     */
    function validate_view_json(views_json) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passStringToWasm0(views_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.validate_view_json(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.validate_view_json = validate_view_json;

    /**
     * Verify detached XAdES, CAdES (`.p7s`), RFC 3161 (`.tst`), and `ASiCManifest` digests
     * inside an ETSI ASiC-E or ASiC-S ZIP container and return JSON.
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function verify_asic_zip_json(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.verify_asic_zip_json(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.verify_asic_zip_json = verify_asic_zip_json;

    /**
     * Verify a Compact JAdES (`ETSI TS 119 182-1`) token against explicit DER trust anchors and
     * return a JSON report (including `lote_snapshot` when the payload is an ETSI TS 119 602 LoTE).
     * @param {string} compact_jades
     * @param {Array<any>} trust_anchors
     * @param {Array<any>} intermediates
     * @param {Array<any>} crls
     * @param {Array<any>} ocsp_responses
     * @param {bigint} verification_time_unix_seconds
     * @param {boolean} require_revocation
     * @returns {string}
     */
    function verify_jades_json(compact_jades, trust_anchors, intermediates, crls, ocsp_responses, verification_time_unix_seconds, require_revocation) {
        let deferred5_0;
        let deferred5_1;
        try {
            const val2 = BigInt.asIntN(64, verification_time_unix_seconds);
            const val3 = +require_revocation;
            const ptr0 = passStringToWasm0(compact_jades, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.verify_jades_json(ptr0, len0, trust_anchors, intermediates, crls, ocsp_responses, val2, val3);
            var ptr4 = ret[0];
            var len4 = ret[1];
            if (ret[3]) {
                ptr4 = 0; len4 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred5_0 = ptr4;
            deferred5_1 = len4;
            return getStringFromWasm0(ptr4, len4);
        } finally {
            wasm.__wbindgen_free(deferred5_0, deferred5_1, 1);
        }
    }
    exports.verify_jades_json = verify_jades_json;

    /**
     * @param {Uint8Array | number[]} bytes
     * @param {string} kind
     * @param {any} signer_inputs
     * @param {any} tsa_inputs
     * @param {bigint} verification_time
     * @param {boolean} require_revocation
     * @returns {string}
     */
    function verify_local_document_json(bytes, kind, signer_inputs, tsa_inputs, verification_time, require_revocation) {
        let deferred6_0;
        let deferred6_1;
        try {
            const val3 = BigInt.asIntN(64, verification_time);
            const val4 = +require_revocation;
            let ptr0, len0, ptr1, len1;
            try {
                ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
                len0 = WASM_VECTOR_LEN;
                ptr1 = passStringToWasm0(kind, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                len1 = WASM_VECTOR_LEN;
            } catch (e) {
                if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
                if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
                throw e;
            }
            const ret = wasm.verify_local_document_json(ptr0, len0, ptr1, len1, signer_inputs, tsa_inputs, val3, val4);
            var ptr5 = ret[0];
            var len5 = ret[1];
            if (ret[3]) {
                ptr5 = 0; len5 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred6_0 = ptr5;
            deferred6_1 = len5;
            return getStringFromWasm0(ptr5, len5);
        } finally {
            wasm.__wbindgen_free(deferred6_0, deferred6_1, 1);
        }
    }
    exports.verify_local_document_json = verify_local_document_json;

    /**
     * Verify a Compact JAdES-signed ETSI TS 119 602 JSON LoTE against explicit DER trust anchors,
     * enforce `NextUpdate` freshness, and return a JSON summary including `snapshot`, `freshness`,
     * `warnings`, and active CA/TSA anchor counts.
     * @param {string} compact_jades
     * @param {Array<any>} trust_anchors
     * @param {Array<any>} intermediates
     * @param {Array<any>} crls
     * @param {Array<any>} ocsp_responses
     * @param {bigint} verification_time_unix_seconds
     * @param {boolean} require_revocation
     * @returns {string}
     */
    function verify_lote_jades_json(compact_jades, trust_anchors, intermediates, crls, ocsp_responses, verification_time_unix_seconds, require_revocation) {
        let deferred5_0;
        let deferred5_1;
        try {
            const val2 = BigInt.asIntN(64, verification_time_unix_seconds);
            const val3 = +require_revocation;
            const ptr0 = passStringToWasm0(compact_jades, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.verify_lote_jades_json(ptr0, len0, trust_anchors, intermediates, crls, ocsp_responses, val2, val3);
            var ptr4 = ret[0];
            var len4 = ret[1];
            if (ret[3]) {
                ptr4 = 0; len4 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred5_0 = ptr4;
            deferred5_1 = len4;
            return getStringFromWasm0(ptr4, len4);
        } finally {
            wasm.__wbindgen_free(deferred5_0, deferred5_1, 1);
        }
    }
    exports.verify_lote_jades_json = verify_lote_jades_json;

    /**
     * Perform 2-stage offline verification of an ETSI TS 119 612 LOTL XML followed by a referenced
     * national/regional TSL XML against explicit LOTL trust anchors, returning JSON.
     * @param {Uint8Array | number[]} lotl_xml
     * @param {Uint8Array | number[]} child_tsl_xml
     * @param {Array<any>} lotl_anchors
     * @param {bigint} verification_time_unix_seconds
     * @param {boolean} allow_expired_next_update
     * @param {string | null} [territory_filter]
     * @returns {string}
     */
    function verify_lotl_and_child_tsl_json(lotl_xml, child_tsl_xml, lotl_anchors, verification_time_unix_seconds, allow_expired_next_update, territory_filter) {
        let deferred7_0;
        let deferred7_1;
        try {
            const val4 = BigInt.asIntN(64, verification_time_unix_seconds);
            const val5 = +allow_expired_next_update;
            let ptr0, len0, ptr1, len1, ptr2, len2;
            try {
                ptr0 = passArray8ToWasm0(lotl_xml, wasm.__wbindgen_malloc);
                len0 = WASM_VECTOR_LEN;
                ptr1 = passArray8ToWasm0(child_tsl_xml, wasm.__wbindgen_malloc);
                len1 = WASM_VECTOR_LEN;
                ptr2 = isLikeNone(territory_filter) ? 0 : passStringToWasm0(territory_filter, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
                len2 = WASM_VECTOR_LEN;
            } catch (e) {
                if (ptr2) { wasm.__wbindgen_free(ptr2, len2 * 1, 1); }
                if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
                if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
                throw e;
            }
            const ret = wasm.verify_lotl_and_child_tsl_json(ptr0, len0, ptr1, len1, lotl_anchors, val4, val5, ptr2, len2);
            var ptr6 = ret[0];
            var len6 = ret[1];
            if (ret[3]) {
                ptr6 = 0; len6 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred7_0 = ptr6;
            deferred7_1 = len6;
            return getStringFromWasm0(ptr6, len6);
        } finally {
            wasm.__wbindgen_free(deferred7_0, deferred7_1, 1);
        }
    }
    exports.verify_lotl_and_child_tsl_json = verify_lotl_and_child_tsl_json;

    /**
     * Verify PDF / PAdES signatures (ByteRange, CMS/CAdES, RFC 3161 DocTimeStamp, Shadow Attack check) as JSON.
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function verify_pdf_signatures_json(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.verify_pdf_signatures_json(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.verify_pdf_signatures_json = verify_pdf_signatures_json;

    /**
     * Verify PDF / PAdES signatures and certificate paths using offline DER inputs.
     * @param {Uint8Array | number[]} bytes
     * @param {Array<any>} trust_anchors
     * @param {Array<any>} intermediates
     * @param {Array<any>} crls
     * @param {Array<any>} ocsp_responses
     * @param {bigint} verification_time_unix_seconds
     * @param {boolean} require_revocation
     * @returns {string}
     */
    function verify_pdf_signatures_with_trust_json(bytes, trust_anchors, intermediates, crls, ocsp_responses, verification_time_unix_seconds, require_revocation) {
        let deferred5_0;
        let deferred5_1;
        try {
            const val2 = BigInt.asIntN(64, verification_time_unix_seconds);
            const val3 = +require_revocation;
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.verify_pdf_signatures_with_trust_json(ptr0, len0, trust_anchors, intermediates, crls, ocsp_responses, val2, val3);
            var ptr4 = ret[0];
            var len4 = ret[1];
            if (ret[3]) {
                ptr4 = 0; len4 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred5_0 = ptr4;
            deferred5_1 = len4;
            return getStringFromWasm0(ptr4, len4);
        } finally {
            wasm.__wbindgen_free(deferred5_0, deferred5_1, 1);
        }
    }
    exports.verify_pdf_signatures_with_trust_json = verify_pdf_signatures_with_trust_json;

    /**
     * Verify an ETSI TS 119 612 Trust Service Status List (TSL) XML against explicit LOTL trust
     * anchors and return a JSON summary including `is_trusted`, `ca_anchor_count`,
     * `tsa_anchor_count`, `next_update_expired`, `rejection_reasons`, and the parsed TSL.
     * @param {Uint8Array | number[]} bytes
     * @param {Array<any>} lotl_anchors
     * @param {Array<any>} intermediates
     * @param {Array<any>} crls
     * @param {Array<any>} ocsp_responses
     * @param {bigint} verification_time_unix_seconds
     * @param {boolean} require_revocation
     * @param {boolean} allow_expired_next_update
     * @returns {string}
     */
    function verify_tsl_and_extract_trust_json(bytes, lotl_anchors, intermediates, crls, ocsp_responses, verification_time_unix_seconds, require_revocation, allow_expired_next_update) {
        let deferred6_0;
        let deferred6_1;
        try {
            const val2 = BigInt.asIntN(64, verification_time_unix_seconds);
            const val3 = +require_revocation;
            const val4 = +allow_expired_next_update;
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.verify_tsl_and_extract_trust_json(ptr0, len0, lotl_anchors, intermediates, crls, ocsp_responses, val2, val3, val4);
            var ptr5 = ret[0];
            var len5 = ret[1];
            if (ret[3]) {
                ptr5 = 0; len5 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred6_0 = ptr5;
            deferred6_1 = len5;
            return getStringFromWasm0(ptr5, len5);
        } finally {
            wasm.__wbindgen_free(deferred6_0, deferred6_1, 1);
        }
    }
    exports.verify_tsl_and_extract_trust_json = verify_tsl_and_extract_trust_json;

    /**
     * Verify the XMLDSig signature values and same-document reference digests.
     * @param {Uint8Array | number[]} bytes
     * @returns {string}
     */
    function verify_xml_signatures_json(bytes) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.verify_xml_signatures_json(ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
    exports.verify_xml_signatures_json = verify_xml_signatures_json;

    /**
     * Verify XMLDSig integrity and certificate paths using offline DER inputs.
     * @param {Uint8Array | number[]} bytes
     * @param {Array<any>} trust_anchors
     * @param {Array<any>} intermediates
     * @param {Array<any>} crls
     * @param {Array<any>} ocsp_responses
     * @param {bigint} verification_time_unix_seconds
     * @param {boolean} require_revocation
     * @returns {string}
     */
    function verify_xml_signatures_with_trust_json(bytes, trust_anchors, intermediates, crls, ocsp_responses, verification_time_unix_seconds, require_revocation) {
        let deferred5_0;
        let deferred5_1;
        try {
            const val2 = BigInt.asIntN(64, verification_time_unix_seconds);
            const val3 = +require_revocation;
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.verify_xml_signatures_with_trust_json(ptr0, len0, trust_anchors, intermediates, crls, ocsp_responses, val2, val3);
            var ptr4 = ret[0];
            var len4 = ret[1];
            if (ret[3]) {
                ptr4 = 0; len4 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred5_0 = ptr4;
            deferred5_1 = len4;
            return getStringFromWasm0(ptr4, len4);
        } finally {
            wasm.__wbindgen_free(deferred5_0, deferred5_1, 1);
        }
    }
    exports.verify_xml_signatures_with_trust_json = verify_xml_signatures_with_trust_json;

    /**
     * Verify standalone XMLDSig/XAdES signatures with offline DER trust inputs and render the
     * result directly as an ETSI TS 119 102-2 XML `<vr:ValidationReport>`.
     * @param {Uint8Array | number[]} bytes
     * @param {Array<any>} trust_anchors
     * @param {Array<any>} intermediates
     * @param {Array<any>} crls
     * @param {Array<any>} ocsp_responses
     * @param {bigint} verification_time_unix_seconds
     * @param {boolean} require_revocation
     * @returns {string}
     */
    function verify_xml_to_etsi_report_xml(bytes, trust_anchors, intermediates, crls, ocsp_responses, verification_time_unix_seconds, require_revocation) {
        let deferred5_0;
        let deferred5_1;
        try {
            const val2 = BigInt.asIntN(64, verification_time_unix_seconds);
            const val3 = +require_revocation;
            const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.verify_xml_to_etsi_report_xml(ptr0, len0, trust_anchors, intermediates, crls, ocsp_responses, val2, val3);
            var ptr4 = ret[0];
            var len4 = ret[1];
            if (ret[3]) {
                ptr4 = 0; len4 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred5_0 = ptr4;
            deferred5_1 = len4;
            return getStringFromWasm0(ptr4, len4);
        } finally {
            wasm.__wbindgen_free(deferred5_0, deferred5_1, 1);
        }
    }
    exports.verify_xml_to_etsi_report_xml = verify_xml_to_etsi_report_xml;
    function __wbg_get_imports() {
        const import0 = {
            __proto__: null,
            __wbg___wbindgen_is_undefined_0f0b54445780118d: function(arg0) {
                const ret = arg0 === undefined;
                return ret;
            },
            __wbg___wbindgen_throw_5fdf39e2e70b75b3: function(arg0, arg1) {
                throw new Error(getStringFromWasm0(arg0, arg1));
            },
            __wbg_getRandomValues_2dd18d196cda08aa: function() { return handleError(function (arg0, arg1) {
                globalThis.crypto.getRandomValues(getArrayU8FromWasm0(arg0, arg1));
            }, arguments); },
            __wbg_get_3cff25fa59904b7a: function(arg0, arg1) {
                const ret = arg0[arg1 >>> 0];
                return ret;
            },
            __wbg_get_unchecked_c433d9bd21adda30: function(arg0, arg1) {
                const ret = arg0[arg1 >>> 0];
                return ret;
            },
            __wbg_instanceof_Uint8Array_12e63a09294277d5: function(arg0) {
                let result;
                try {
                    result = arg0 instanceof Uint8Array;
                } catch (_) {
                    result = false;
                }
                const ret = result;
                return ret;
            },
            __wbg_isArray_be604e9114d2452d: function(arg0) {
                const ret = Array.isArray(arg0);
                return ret;
            },
            __wbg_length_3ab5ad809ab3438d: function(arg0) {
                const ret = arg0.length;
                return ret;
            },
            __wbg_length_6113f018ede03ea4: function(arg0) {
                const ret = arg0.length;
                return ret;
            },
            __wbg_prototypesetcall_b166d12b7c89fd45: function(arg0, arg1, arg2) {
                Uint8Array.prototype.set.call(getArrayU8FromWasm0(arg0, arg1), arg2);
            },
            __wbindgen_generic_0000000000000001: function(arg0, arg1) {
                // Cast intrinsic for `Ref(String) -> Externref`.
                const ret = getStringFromWasm0(arg0, arg1);
                return ret;
            },
            __wbindgen_init_externref_table: function() {
                const table = wasm.__wbindgen_externrefs;
                table.set(0, undefined);
                table.set(1024, undefined);
                table.set(1025, null);
                table.set(1026, true);
                table.set(1027, false);
            },
        };
        return {
            __proto__: null,
            "./sorane_xml_bg.js": import0,
        };
    }

    function addToExternrefTable0(obj) {
        const idx = wasm.__externref_table_alloc();
        wasm.__wbindgen_externrefs.set(idx, obj);
        return idx;
    }

    function getArrayU8FromWasm0(ptr, len) {
        ptr = ptr >>> 0;
        return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
    }

    function getStringFromWasm0(ptr, len) {
        ptr = ptr >>> 0;
        if (len <= 12) {
            const mem = getUint8ArrayMemory0();
            const end = ptr + len;
            let str = '';
            let i = ptr;
            for (; i + 4 <= end; i += 4) {
                const a = mem[i], b = mem[i + 1], c = mem[i + 2], d = mem[i + 3];
                if ((a | b | c | d) > 0x7F) break;
                str += String.fromCharCode(a, b, c, d);
            }
            for (; i < end; i++) {
                if (mem[i] > 0x7F) break;
                str += String.fromCharCode(mem[i]);
            }
            if (i === end) return str;
        }
        return decodeText(getUint8ArrayMemory0().subarray(ptr, ptr + len));
    }

    let cachedUint8ArrayMemory0 = null;
    function getUint8ArrayMemory0() {
        if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
            cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
        }
        return cachedUint8ArrayMemory0;
    }

    function handleError(f, args) {
        try {
            return f.apply(this, args);
        } catch (e) {
            const idx = addToExternrefTable0(e);
            wasm.__wbindgen_exn_store(idx);
            return null;
        }
    }

    function isLikeNone(x) {
        return x === undefined || x === null;
    }

    function passArray8ToWasm0(arg, malloc) {
        const ptr = malloc(arg.length * 1, 1) >>> 0;
        getUint8ArrayMemory0().set(arg, ptr / 1);
        WASM_VECTOR_LEN = arg.length;
        return ptr;
    }

    function passStringToWasm0(arg, malloc, realloc) {
        if (realloc === undefined) {
            const buf = cachedTextEncoder.encode(arg);
            const ptr = malloc(buf.length, 1) >>> 0;
            getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
            WASM_VECTOR_LEN = buf.length;
            return ptr;
        }

        let len = arg.length;
        let ptr = malloc(len, 1) >>> 0;

        const mem = getUint8ArrayMemory0();

        let offset = 0;

        for (; offset < len; offset++) {
            const code = arg.charCodeAt(offset);
            if (code > 0x7F) break;
            mem[ptr + offset] = code;
        }
        if (offset !== len) {
            if (offset !== 0) {
                arg = arg.slice(offset);
            }
            ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
            const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
            const ret = cachedTextEncoder.encodeInto(arg, view);

            offset += ret.written;
            ptr = realloc(ptr, len, offset, 1) >>> 0;
        }

        WASM_VECTOR_LEN = offset;
        return ptr;
    }

    function takeFromExternrefTable0(idx) {
        const value = wasm.__wbindgen_externrefs.get(idx);
        wasm.__externref_table_dealloc(idx);
        return value;
    }

    let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
    cachedTextDecoder.decode();
    function decodeText(bytes) {
        return cachedTextDecoder.decode(bytes);
    }

    const cachedTextEncoder = new TextEncoder();

    if (!('encodeInto' in cachedTextEncoder)) {
        cachedTextEncoder.encodeInto = function (arg, view) {
            const buf = cachedTextEncoder.encode(arg);
            view.set(buf);
            return {
                read: arg.length,
                written: buf.length
            };
        };
    }

    let WASM_VECTOR_LEN = 0;

    let wasmModule, wasmInstance, wasm;
    function __wbg_finalize_init(instance, module) {
        wasmInstance = instance;
        wasm = instance.exports;
        wasmModule = module;
        cachedUint8ArrayMemory0 = null;
        wasm.__wbindgen_start();
        return wasm;
    }

    async function __wbg_load(module, imports) {
        if (typeof Response === 'function' && module instanceof Response) {
            if (!module.ok) {
                throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
            }

            if (typeof WebAssembly.instantiateStreaming === 'function') {
                try {
                    return await WebAssembly.instantiateStreaming(module, imports);
                } catch (e) {
                    const validResponse = expectedResponseType(module.type);

                    if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                        console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                    } else { throw e; }
                }
            }

            const bytes = await module.arrayBuffer();
            return await WebAssembly.instantiate(bytes, imports);
        } else {
            const instance = await WebAssembly.instantiate(module, imports);

            if (instance instanceof WebAssembly.Instance) {
                return { instance, module };
            } else {
                return instance;
            }
        }

        function expectedResponseType(type) {
            switch (type) {
                case 'basic': case 'cors': case 'default': return true;
            }
            return false;
        }
    }

    function initSync(module) {
        if (wasm !== undefined) return wasm;


        if (module !== undefined) {
            if (Object.getPrototypeOf(module) === Object.prototype) {
                ({module} = module)
            } else {
                console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
            }
        }

        const imports = __wbg_get_imports();
        if (!(module instanceof WebAssembly.Module)) {
            module = new WebAssembly.Module(module);
        }
        const instance = new WebAssembly.Instance(module, imports);
        return __wbg_finalize_init(instance, module);
    }

    let __wbg_init_promise;
    async function __wbg_init(module_or_path) {
        if (wasm !== undefined) return wasm;
        if (__wbg_init_promise === undefined) {
            __wbg_init_promise = __wbg_init_once(module_or_path);
            __wbg_init_promise.catch(() => { __wbg_init_promise = undefined; });
        }
        return __wbg_init_promise;
    }

    async function __wbg_init_once(module_or_path) {

        if (module_or_path !== undefined) {
            if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
                ({module_or_path} = module_or_path)
            } else {
                console.warn('using deprecated parameters for the initialization function; pass a single object instead')
            }
        }

        if (module_or_path === undefined && script_src !== undefined) {
            module_or_path = script_src.replace(/\.js$/, "_bg.wasm");
        }
        const imports = __wbg_get_imports();

        if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
            module_or_path = fetch(module_or_path);
        }

        const { instance, module } = await __wbg_load(await module_or_path, imports);

        return __wbg_finalize_init(instance, module);
    }

    return Object.assign(__wbg_init, { initSync }, exports);
})({ __proto__: null });
